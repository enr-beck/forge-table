#!/usr/bin/env bash
# Shows the protocol version of the working tree, of main and of every remote branch not merged into main,
# and which version a change here should use. Usage: .claude/skills/protocol-change/protocol-version.sh
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 1
file=packages/protocol/src/version.ts
java=apps/gateway/src/main/java/forgetable/gateway/protocol/ProtocolVersion.java
number() { sed -n 's/.*\(PROTOCOL_VERSION\|VALUE\) = \([0-9]*\);.*/\2/p'; }

git fetch -q origin || echo "warning: git fetch failed, remote branches may be outdated"
here="$(number <"$file")"
here_java="$(number <"$java")"
main="$(git show "origin/main:$file" | number)"
echo "working tree: $here (Java: $here_java)"
echo "origin/main:  $main"
[ "$here" = "$here_java" ] || echo "MISMATCH between TypeScript and Java"

current="origin/$(git branch --show-current)"
highest="$main"
taken=""
while read -r branch; do
    case "$branch" in "$current" | origin/main | origin | origin/HEAD) continue ;; esac
    version="$(git show "$branch:$file" 2>/dev/null | number)"
    [ -n "$version" ] && [ "$version" -gt "$main" ] || continue
    echo "$branch: $version"
    [ "$version" = "$here" ] && taken=yes
    [ "$version" -gt "$highest" ] && highest="$version"
done < <(git branch -r --no-merged origin/main --format='%(refname:short)')

if [ "$here" -gt "$main" ] && [ -z "$taken" ]; then
    echo "=> keep $here: already raised here and not used by another branch"
else
    echo "=> use $((highest + 1))"
fi
