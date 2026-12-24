#!/usr/bin/env bash
# Starts gateway and web client for playing or developing on this machine, in one terminal:
#   1. compiles and starts the gateway (port 8080),
#   2. starts the Vite dev server (port 5173; changes in apps/web show at once).
# Then open http://localhost:5173. Ctrl+C stops both. After changing Java code, start it again.
#
# Needs npm, Maven and JDK 17+ (found by itself in the usual places, see lib.sh). Run from a terminal, on Windows from Git Bash:
#   cd <repo> && ./scripts/dev.sh
# Any FT_* setting (see .env.example) can be exported before, except FT_PORT: the dev server expects 8080.
#
# Start from a scenario (a fixed board) instead of shuffled decks; without NAME it lists them. The boards to play by
# hand are in apps/gateway/src/test/resources/scenarios/try/, the ones of the gateway tests in the folder above it:
#   cd <repo> && ./scripts/dev.sh --scenario dice-and-orb
# The page then starts the board against the AI by itself and shows the guide from the file's comment lines
# (Goal / Try / Expect, see docs/development.md) at the table.
#
# Choose one of the boards to play by hand in the browser instead (the last tile of the start page lists them; another one any time at the table):
#   cd <repo> && ./scripts/dev.sh --scenarios
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
. "$repo/scripts/lib.sh"
scenario_dir="$repo/apps/gateway/src/test/resources/scenarios"
scenario=""
choose_scenario=""

list_scenarios() {
    echo "To play by hand ($scenario_dir/try):"
    list_folder "$scenario_dir/try"
    echo "Of the gateway tests ($scenario_dir):"
    list_folder "$scenario_dir"
}

list_folder() {
    for f in "$1"/*.txt; do
        name="$(basename "$f" .txt)"
        # The first comment line says what the scenario is about ("# Goal: ..." in newer files).
        about="$(grep -m1 "^#" "$f" | sed -e "s/^# *//" -e "s/^Goal: *//")"
        printf "  %-24s %s\n" "$name" "$about"
    done
}

while [ $# -gt 0 ]; do
    case "$1" in
    --scenario)
        if [ $# -lt 2 ]; then
            list_scenarios
            exit 0
        fi
        scenario="$2"
        shift 2
        ;;
    --scenarios)
        choose_scenario=yes
        shift
        ;;
    *)
        echo "error: unknown option $1 (known: --scenarios, --scenario [NAME])" >&2
        exit 1
        ;;
    esac
done
if [ -n "$scenario" ]; then
    scenario_file="$scenario.txt"
    if [ -f "$scenario_dir/try/$scenario.txt" ]; then
        scenario_file="try/$scenario.txt"
    elif [ ! -f "$scenario_dir/$scenario.txt" ]; then
        echo "error: no scenario $scenario" >&2
        list_scenarios >&2
        exit 1
    fi
    # Every game in this run starts from this board. Relative to apps/gateway, where the gateway runs: a /c/...
    # path from Git Bash would not be a path for Java on Windows.
    export FT_START_STATE="src/test/resources/scenarios/$scenario_file"
    # The client starts it at once and shows its guide (phase 059).
    export FT_SCENARIO_GUIDE=true
fi
if [ -n "$choose_scenario" ]; then
    # The client lists these files and starts the one chosen (phase 066). Relative for the same reason as above.
    export FT_SCENARIO_DIR="src/test/resources/scenarios/try"
fi
gateway_port=8080
web_port=5173
logdir="$(mktemp -d)"
gateway_pid=""
web_pid=""

use_java_and_maven
require_tools npm mvn java curl
if [ ! -d "$repo/node_modules" ]; then
    echo "error: npm packages are missing. Run once: cd $repo && npm install" >&2
    exit 1
fi
require_free_port "$gateway_port"
require_free_port "$web_port"

stop_all() {
    trap - INT TERM EXIT
    echo
    echo "Stopping ..."
    stop_tree "$web_pid"
    stop_tree "$gateway_pid"
    if [ -n "$web_pid" ]; then stop_port "$web_port"; fi
    if [ -n "$gateway_pid" ]; then stop_port "$gateway_port"; fi
    echo "Stopped. Logs: $logdir"
    exit "$1"
}
trap 'stop_all 0' INT TERM
trap 'stop_all $?' EXIT

# Ends the script with the last log lines if one of the two programs is no longer running.
check_running() {
    if ! kill -0 "$gateway_pid" 2>/dev/null; then
        echo "error: the gateway stopped. Its output:" >&2
        tail -20 "$logdir/gateway.log" >&2
        exit 1
    fi
    if ! kill -0 "$web_pid" 2>/dev/null; then
        echo "error: the web client stopped. Its output:" >&2
        tail -20 "$logdir/web.log" >&2
        exit 1
    fi
}

echo "[1/2] Compiling the gateway ..."
(cd "$repo/apps/gateway" && mvn -q compile 2>&1 | tail -20)

echo "[2/2] Starting gateway and web client (Forge needs a few seconds to load) ..."
(cd "$repo/apps/gateway" && FT_PORT="$gateway_port" mvn -q exec:exec@gateway >"$logdir/gateway.log" 2>&1) &
gateway_pid=$!
# strictPort: fail instead of moving to another port, whose origin the gateway would refuse.
(cd "$repo" && npm run dev -w @forge-table/web -- --port "$web_port" --strictPort >"$logdir/web.log" 2>&1) &
web_pid=$!
ready=""
for _ in $(seq 1 120); do
    check_running
    if curl -s -o /dev/null "http://127.0.0.1:$gateway_port/console/" && curl -s -o /dev/null "http://localhost:$web_port/"; then
        ready=yes
        break
    fi
    sleep 1
done
if [ -z "$ready" ]; then
    echo "error: not ready after 2 minutes. Logs: $logdir" >&2
    exit 1
fi

echo
echo "  Play:  http://localhost:$web_port"
if [ -n "$scenario" ]; then
    echo "  Scenario $scenario: the page starts it against the AI by itself; after the game: Start scenario."
    echo
    # The guide: the comment block before the first game line.
    sed -n "/^[^#]/q; s/^# \\{0,1\\}/    /p" "$scenario_dir/$scenario_file"
    echo
fi
if [ -n "$choose_scenario" ]; then
    echo "  Scenarios: choose one on the start page (Choose a scenario ...); no restart needed for another one."
fi
echo "  Ctrl+C stops both. Logs: $logdir"
echo
while true; do
    check_running
    sleep 1
done
