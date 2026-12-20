#!/usr/bin/env bash
# The checks that have to pass before a PR: formatting (Prettier, Spotless), lint, typecheck,
# web/protocol tests and the gateway's contract and hidden-info tests (under a minute once set up).
# Runs from a fresh clone on Ubuntu (cloud sessions, the Stop hook in .claude/hooks/on-stop.sh) as well as
# on the owner's machine; sets up only what is missing. Usage: scripts/check.sh [--full]
#   --full  all gateway tests (they play whole games: ~90 s on 12 cores, ~10 min on 4)
# Left to CI because they are slow: the whole gateway suite, web build, AI simulator, Playwright smoke test.
# Exit 0 = everything passed.
set -uo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"

# Claude cloud workspace: repo.maven.apache.org is blocked, repo1.maven.org serves the same content
# (planning/learnings/cloud-workspace.md). Never touches an existing settings.xml.
if [ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && [ ! -e "$HOME/.m2/settings.xml" ]; then
    mkdir -p "$HOME/.m2"
    echo '<settings><mirrors><mirror><id>central1</id><mirrorOf>central</mirrorOf><url>https://repo1.maven.org/maven2</url></mirror></mirrors></settings>' >"$HOME/.m2/settings.xml"
    echo "setup: Maven mirror repo1.maven.org in ~/.m2/settings.xml"
fi

if [ ! -e vendor/forge/pom.xml ]; then
    echo "setup: vendor/forge submodule"
    git submodule update --init --depth 1 vendor/forge 2>&1 | tail -3
fi

forge_version="$(sed -n 's:.*<forge.version>\(.*\)</forge.version>.*:\1:p' apps/gateway/pom.xml | head -1)"
if [ ! -e "${FT_MAVEN_LOCAL_REPO:-$HOME/.m2/repository}/forge/forge-gui/$forge_version" ]; then
    echo "setup: Forge $forge_version into ~/.m2 (scripts/build-forge.sh, about a minute)"
    (. scripts/lib.sh && use_java_and_maven && ./scripts/build-forge.sh 2>&1 | tail -20) || {
        echo "FAIL  setup: scripts/build-forge.sh"
        exit 1
    }
fi

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
    echo "setup: npm ci"
    npm ci --no-audit --no-fund 2>&1 | tail -5
fi

# The skill script runs every step, prints one line per step (relevant lines on failure) and
# exits with 1 if any step failed.
mode=quick
if [ "${1:-}" = "--full" ]; then mode=full; fi
if .claude/skills/check/check.sh "$mode"; then
    echo "check.sh: all checks passed"
else
    echo "check.sh: checks failed (see FAIL lines above)"
    exit 1
fi
