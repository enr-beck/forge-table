#!/usr/bin/env bash
# Waits for the GitHub Actions run of the current commit and prints a compact result:
# job and step status with timings, and on failure only the relevant error lines.
# Usage: .claude/skills/ci-watch/ci-watch.sh [max-wait-seconds]   (default 540)
# The limit counts from the start of the script; the default stays below the 600 s limit of Claude's Bash tool.
set -uo pipefail
repo="enr-beck/forge-table"
sha="$(git rev-parse HEAD)"
max="${1:-540}"

# Only push runs: a PR from a branch of this repository also gets a pull_request run with all jobs skipped.
run=""
for _ in $(seq 1 30); do
    run="$(gh run list -R "$repo" --commit "$sha" --event push --limit 1 --json databaseId -q '.[0].databaseId' 2>/dev/null)"
    [ -n "$run" ] && break
    sleep 5
done
if [ -z "$run" ]; then
    echo "No CI run found for commit $sha (pushed? workflow triggers on this branch?)"
    exit 2
fi
echo "Run $run for ${sha:0:7}: https://github.com/$repo/actions/runs/$run"

while :; do
    status="$(gh run view "$run" -R "$repo" --json status -q .status 2>/dev/null)"
    [ "$status" = "completed" ] && break
    if [ "$SECONDS" -ge "$max" ]; then
        echo "Still $status after ${max}s; current steps:"
        gh run view "$run" -R "$repo" --json jobs \
            -q '.jobs[] | .name + ": " + ([.steps[] | select(.status=="in_progress") | .name + " since " + .startedAt] | join(", "))'
        exit 3
    fi
    sleep 10
done

gh run view "$run" -R "$repo" --json jobs -q '
  .jobs[] | "== " + .name + ": " + .conclusion,
  (.steps[] | select(.name | test("^(Set up job|Post |Complete job)") | not)
            | "   " + (.conclusion // .status) + "  " + .name + "  " + (.startedAt // "") + " -> " + (.completedAt // ""))'

conclusion="$(gh run view "$run" -R "$repo" --json conclusion -q .conclusion)"
if [ "$conclusion" != "success" ]; then
    echo "--- relevant lines from failed steps ---"
    tab="$(printf '\t')" # the sed of macOS does not know \t
    gh run view "$run" -R "$repo" --log-failed 2>/dev/null \
        | sed "s/^[^$tab]*$tab[^$tab]*$tab[^ ]* //" \
        | grep -E "ERROR|FAIL|Tests run:|AssertionFailed|Exception|error TS|✗|×|cannot find symbol|location:" \
        | grep -vE "Re-run Maven|Help 1|full stack trace|following articles|^\[ERROR\] *$" \
        | cut -c1-800 | head -40
    exit 1
fi
