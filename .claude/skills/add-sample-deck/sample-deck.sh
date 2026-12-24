#!/usr/bin/env bash
# Checks and adds sample decks (decks/*.txt). Usage: see usage() or SKILL.md.
set -uo pipefail
skill="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$skill/../../.." && pwd)"
. "$repo/scripts/lib.sh"
export FT_IMAGES_ENABLED=false # never load images from Scryfall here
gateway="$repo/apps/gateway"
work="$(mktemp -d)"

usage() {
    cat <<'TEXT'
sample-deck.sh check <list.txt>                       Forge's verdict, similar sample decks, the cards' texts
sample-deck.sh add <list.txt> <id> <format> <source>  write decks/<id>.txt in the common pattern (--replace: overwrite, --name "<Name>": other display name)
sample-deck.sh verify [id]                            header, guide texts (de + en), README count
sample-deck.sh play <id>                              the bot plays 2 games with the deck, reports crashes and stalls
sample-deck.sh winrate <id> [games per opponent]      Forge's AI plays it against all other sample decks (default 3)
TEXT
    exit 2
}

node_part() { node "$(native_path "$skill/sample-deck.mjs")" "$@"; }

# Something runs on 8080 (the owner's gateway): build in a copy, as the skill check does.
prepare_java() {
    use_java_and_maven
    require_tools mvn java curl
    if curl -s -o /dev/null --max-time 3 http://127.0.0.1:8080/; then
        copy_gateway "$repo" "$work/copy"
        gateway="$work/copy/apps/gateway"
        FT_FORGE_ASSETS_DIR="$(native_path "$repo/vendor/forge/forge-gui")"
        export FT_FORGE_ASSETS_DIR
    fi
}

need_deck() {
    [ -f "$repo/decks/$1.txt" ] || { echo "error: decks/$1.txt does not exist" >&2; exit 1; }
}

mode="${1:-}"
[ $# -gt 0 ] && shift
code=0
case "$mode" in
    check)
        [ $# -eq 1 ] || usage
        node_part tidy "$(native_path "$1")" >"$work/deck.txt" || exit 1
        prepare_java
        echo "== Forge"
        (cd "$gateway" && mvn -q -B compile exec:java -Dexec.mainClass=forgetable.gateway.deck.DeckCheckMain \
            "-Dexec.args='$(native_path "$work/deck.txt")'") >"$work/forge.log" 2>&1 || code=1
        if grep -q '^LEGAL' "$work/forge.log"; then
            grep -E '^(COLORS|LEGAL|UNKNOWN|PROBLEM|NOT) ?' "$work/forge.log" | cut -c1-600
            node_part color-name "$(sed -n 's/^COLORS //p' "$work/forge.log" | tr -d '\r')"
        else
            echo "FAIL: Forge gave no verdict"
            tail -20 "$work/forge.log" | cut -c1-400
        fi
        node_part similar "$(native_path "$work/deck.txt")"
        node_part cards "$(native_path "$work/deck.txt")"
        ;;
    add)
        [ $# -ge 4 ] || usage
        node_part add "$(native_path "$1")" "${@:2}" || code=1
        ;;
    verify)
        node_part verify "$@" || code=1
        ;;
    play)
        [ $# -eq 1 ] || usage
        need_deck "$1"
        prepare_java
        # A JVM out of memory would hang (Forge's threads keep it alive): end it, the run then reports FAILED.
        export JAVA_TOOL_OPTIONS=-XX:+ExitOnOutOfMemoryError
        # 6 GB: the bot keeps every message, which outgrows 2 GB with a big board in a long game (bant-felidar-tokens: ~9500
        # cards, 4000 actions in 20 turns).
        # Seed 1: against another sample deck; seed 2: against a harmless deck, so the expensive cards come up too.
        (cd "$gateway" && mvn -q -B test-compile exec:exec@bot-run "-Dbot.decks=$1" -Dbot.seed=1 -Dbot.games=2 -Dsim.xmx=6g) >"$work/bot.log" 2>&1
        grep -E '^(GAME|  FOUND|        |COVERED|DONE)' "$work/bot.log" | cut -c1-400
        # "TO CHECK" (an opponent's hand card was shown, mostly by a card effect) needs a look, but is no error.
        if ! grep -q '^DONE' "$work/bot.log" || grep '^  FOUND' "$work/bot.log" | grep -qv 'FOUND TO CHECK'; then
            code=1
            grep -q '^DONE' "$work/bot.log" || tail -20 "$work/bot.log" | cut -c1-400
            echo "transcripts: $(native_path "$gateway/target/bot-run")"
        fi
        ;;
    winrate)
        [ $# -ge 1 ] || usage
        need_deck "$1"
        prepare_java
        # Own folder: the report of a full tournament (target/tournament) stays as it is.
        out="$repo/apps/gateway/target/tournament-$1"
        (cd "$gateway" && mvn -q -B compile exec:exec@tournament "-Dtour.deck=$1" "-Dtour.games=${2:-3}" \
            "-Dtour.out=$(native_path "$out")") >"$work/tour.log" 2>&1 || code=1
        if [ "$code" -eq 0 ]; then
            grep -E "^\|.*$1|^DONE|^\| *(#|Rank|Deck)" "$work/tour.log"
        else
            tail -20 "$work/tour.log" | cut -c1-400
        fi
        ;;
    *) usage ;;
esac
# After a failure the logs (and transcripts in the copy) are still needed.
if [ "$code" -eq 0 ]; then rm -rf "$work"; else echo "logs: $(native_path "$work")"; fi
exit "$code"
