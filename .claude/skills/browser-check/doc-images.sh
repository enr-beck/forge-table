#!/usr/bin/env bash
# Takes the screenshots of README and docs/playing.md (docs/images) again, with the scenes in
# apps/web/e2e/doc-images.ts, and writes them to the output directory. Nothing in docs/images changes:
# look at the pictures, then copy the ones that differ visibly.
# --website takes those of the page on softcapgames.com (docs/images/website) instead, with apps/web/e2e/website-images.ts.
# Usage: .claude/skills/browser-check/doc-images.sh [--website] <output-dir>
set -uo pipefail
repo="$(cd "$(dirname "$0")/../../.." && pwd)"
. "$repo/scripts/lib.sh"
scene=doc-images.ts
if [ "${1:-}" = "--website" ]; then scene=website-images.ts; shift; fi
if [ $# -ne 1 ]; then
    echo "usage: doc-images.sh [--website] <output-dir>" >&2
    exit 2
fi
boards="$(mktemp -d)"
trap 'rm -rf "$boards"' EXIT
touch "$boards/state.txt" # the scenes write their boards into it
FT_START_STATE="$(native_path "$boards")/state.txt"
export FT_START_STATE
"$repo/.claude/skills/browser-check/browser-check.sh" --images "$repo/apps/web/e2e/$scene" "$1"
