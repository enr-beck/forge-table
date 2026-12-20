#!/usr/bin/env bash
# Runs the project's checks with the right JDK and Maven and prints one line per step;
# for a failed step only the relevant lines and the path of the full log. Usage: see usage() or SKILL.md.
set -uo pipefail
repo="$(cd "$(dirname "$0")/../../.." && pwd)"
. "$repo/scripts/lib.sh"
export FT_IMAGES_ENABLED=false # like CI: tests never load from Scryfall
logs="$(mktemp -d)"
gateway="$repo/apps/gateway"

usage() {
    cat <<'TEXT'
check.sh java [Class[,Class...]] [-Dtest.seed=N]   gateway tests (no class = all)
check.sh web [file...]                             Vitest files (paths from apps/web), typecheck and lint of the client
check.sh protocol                                  write fixtures, TS protocol tests, contract and hidden info test
check.sh fix                                       format Java and TypeScript (changes files)
check.sh full                                      everything CI checks, except web build, simulator and smoke test
check.sh quick                                     like full, but of the gateway tests only contract and hidden info
TEXT
    exit 2
}

# step <name> <directory> <command...>
step() {
    local name="$1" dir="$2" start=$SECONDS log code
    shift 2
    log="$logs/${name// /-}.log"
    (cd "$dir" && "$@") >"$log" 2>&1
    code=$?
    if [ "$code" -eq 0 ]; then
        echo "ok    $name ($((SECONDS - start)) s) $(summary "$log")"
        return 0
    fi
    touch "$logs/failed" # a file, because steps may run in the background
    # one echo, so that lines of steps running at the same time do not mix
    echo "FAIL  $name ($((SECONDS - start)) s, exit $code), full log: $(native_path "$log")
$(relevant "$log")"
    return 1
}

# Number of tests: Vitest prints it, Maven with -q does not (then from the reports).
summary() {
    sed 's/\x1b\[[0-9;]*m//g; s/\r$//' "$1" | grep -E '^ +Tests ' | tr -s ' ' | paste -sd ' ' -
}

relevant() {
    local lines
    lines="$(sed 's/\x1b\[[0-9;]*m//g; s/\r$//' "$1" \
        | grep -E 'ERROR|FAIL|STALL|AssertionFailed|AssertionError|Exception|error TS|  error  |✗|×|\[warn\]|symbol:|location:|Expected|Received|^ *❯ .*:[0-9]+' \
        | grep -viE 're-run Maven|^\[ERROR\] \[Help 1\]|full stack trace|following articles|^\[ERROR\] *$|dump file|surefire-reports' \
        | awk '!seen[$0]++' | cut -c1-400 | head -30)"
    if [ -n "$lines" ]; then echo "$lines"; else tail -20 "$1" | cut -c1-400; fi
}

# Something runs on 8080 (the owner's gateway): build in a copy instead, see copy_gateway.
prepare_java() {
    use_java_and_maven
    require_tools mvn java curl
    if curl -s -o /dev/null --max-time 3 http://127.0.0.1:8080/; then
        copy_gateway "$repo" "$logs/copy"
        gateway="$logs/copy/apps/gateway"
        FT_FORGE_ASSETS_DIR="$(native_path "$repo/vendor/forge/forge-gui")"
        export FT_FORGE_ASSETS_DIR
        echo "note: a gateway runs on port 8080, so Java is built in a copy: $(native_path "$gateway")"
    fi
}

# The whole suite runs in 4 JVMs at the same time, if the machine has enough cores for it.
forks() {
    if [ "$(nproc 2>/dev/null || echo 1)" -ge 12 ]; then echo "-DforkCount=4"; fi
}

java_tests() {
    local marker="$logs/marker"
    touch "$marker"
    step "java tests" "$gateway" mvn -q -B test "$@" || return 1
    find "$gateway/target/surefire-reports" -name 'TEST-*.xml' -newer "$marker" -exec sed -n 's/^<testsuite .* tests="\([0-9]*\)".*/\1/p' {} + 2>/dev/null \
        | awk '{n += $1} END {print "      " n + 0 " tests in " NR " classes"}'
}

mode="${1:-}"
[ $# -gt 0 ] && shift
case "$mode" in
    java)
        args=()
        for arg in "$@"; do
            case "$arg" in -*) args+=("$arg") ;; *) args+=("-Dtest=$arg") ;; esac
        done
        prepare_java
        if [ $# -eq 0 ]; then args=($(forks)); fi
        java_tests ${args[@]+"${args[@]}"}
        ;;
    web)
        if [ $# -gt 0 ]; then step "vitest" "$repo/apps/web" npx vitest run "$@"; else step "vitest" "$repo/apps/web" npx vitest run; fi &
        step "typecheck web" "$repo" npm run typecheck -w @forge-table/web &
        step "lint web" "$repo" npx eslint apps/web &
        wait
        ;;
    protocol)
        step "fixtures" "$repo" npm run fixtures -w @forge-table/protocol
        step "protocol tests" "$repo" npm test -w @forge-table/protocol
        step "typecheck" "$repo" npm run typecheck
        prepare_java
        java_tests -Dtest=ProtocolContractTest,HiddenInfoTest
        ;;
    fix)
        use_java_and_maven
        step "format java" "$repo/apps/gateway" mvn -q -B spotless:apply
        step "format web" "$repo" npm run format
        ;;
    full | quick)
        step "format web" "$repo" npm run format:check &
        step "lint" "$repo" npm run lint &
        step "typecheck" "$repo" npm run typecheck &
        step "web and protocol tests" "$repo" npm test &
        # In place, not in the copy: it needs the repo's .gitattributes and does not touch target/classes.
        (use_java_and_maven && step "format java" "$repo/apps/gateway" mvn -q -B spotless:check) &
        wait
        # Java alone: the game tests fail after 5 s of silence, so they get the whole machine.
        prepare_java
        if [ "$mode" = quick ]; then java_tests -Dtest=ProtocolContractTest,HiddenInfoTest; else java_tests $(forks); fi
        ;;
    *) usage ;;
esac
# The copy is only needed to read transcripts after a failure.
if [ -e "$logs/failed" ]; then exit 1; fi
rm -rf "$logs"
