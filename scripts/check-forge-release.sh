#!/usr/bin/env bash
# Is there a newer Forge release tag than the pinned one (forge.version in apps/gateway/pom.xml)?
# Only prints the answer; with --issue it also opens a GitHub issue, once per tag (a closed one counts:
# closing the issue means "skip this release"). Run weekly by .github/workflows/forge-release.yml.
set -euo pipefail
cd "$(dirname "$0")/.."

pinned=$(sed -n 's:.*<forge\.version>\(.*\)</forge\.version>.*:\1:p' apps/gateway/pom.xml)
url=$(git config -f .gitmodules submodule.vendor/forge.url)
# Only plain release tags (forge-2.0.16), no snapshots or other tags.
latest=$(git ls-remote --tags --refs "$url" | sed -nE 's:.*refs/tags/forge-([0-9]+(\.[0-9]+)+)$:\1:p' | sort -V | tail -1)
if [[ -z "$pinned" || -z "$latest" ]]; then
  echo "Could not read the versions (pinned: '$pinned', latest: '$latest')" >&2
  exit 1
fi

if [[ "$(printf '%s\n' "$pinned" "$latest" | sort -V | tail -1)" == "$pinned" ]]; then
  echo "Forge $pinned is up to date (latest release tag: $latest)"
  exit 0
fi
echo "New Forge release: $latest (pinned: $pinned)"
[[ "${1:-}" == "--issue" ]] || exit 0

title="Forge $latest is available"
known=$(TITLE="$title" gh issue list --state all --limit 1000 --json number,title \
  --jq 'map(select(.title == env.TITLE)) | .[0].number // empty')
if [[ -n "$known" ]]; then
  echo "Already reported in issue #$known"
  exit 0
fi
gh issue create --title "$title" --body "forge-table is pinned to Forge $pinned; the newest release tag is \`forge-$latest\`.

- Release: ${url%.git}/releases/tag/forge-$latest
- Changes: ${url%.git}/compare/forge-$pinned...forge-$latest
- How to update: \`planning/learnings/forge.md\`, \"Pinning Forge to a release tag\"

Close this issue to skip the release; the next one gets its own issue."
