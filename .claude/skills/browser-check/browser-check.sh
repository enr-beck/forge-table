#!/usr/bin/env bash
# Plays a Playwright scene against the current code: own copy of the gateway, own web build, free port.
# Servers the owner has running are not touched. Everything is stopped and removed at the end; logs and
# screenshots stay in the output directory.
# Usage: .claude/skills/browser-check/browser-check.sh [--images] <scene.ts> <output-dir>
set -uo pipefail
repo="$(cd "$(dirname "$0")/../../.." && pwd)"
. "$repo/scripts/lib.sh"
images=false
if [ "${1:-}" = "--images" ]; then images=true; shift; fi
if [ $# -ne 2 ] || [ ! -f "$1" ]; then
    echo "usage: browser-check.sh [--images] <scene.ts> <output-dir>" >&2
    exit 2
fi
scene="$1"
mkdir -p "$2"
out="$(cd "$2" && pwd)"
use_java_and_maven
require_tools npx node mvn java curl

work="$(mktemp -d)"
# The scene must lie in apps/web/e2e to find Playwright and the helpers; removed at the end.
spec="$repo/apps/web/e2e/tmp-scene-$$.spec.ts"
pid=""
port=""
cleanup() {
    trap - INT TERM EXIT
    if [ -n "$pid" ]; then
        stop_tree "$pid"
        stop_port "$port"
    fi
    rm -f "$spec"
    rm -rf "$work" 2>/dev/null || { sleep 2; rm -rf "$work"; }
    exit "$1"
}
trap 'cleanup 130' INT TERM
trap 'cleanup $?' EXIT

echo "building ..."
(cd "$repo/apps/web" && npx vite build --outDir "$(native_path "$work")/web") >"$out/web-build.log" 2>&1 &
web_build=$!
copy_gateway "$repo" "$work"
if ! (cd "$work/apps/gateway" && mvn -q -B compile) >"$out/gateway.log" 2>&1; then
    grep ERROR "$out/gateway.log" | head -20
    wait "$web_build"
    exit 1
fi
if ! wait "$web_build"; then
    tail -20 "$out/web-build.log"
    exit 1
fi

port="$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
(
    cd "$work/apps/gateway" || exit 1
    export FT_PORT="$port" FT_WEB_DIR="$(native_path "$work")/web" FT_IMAGES_ENABLED="$images"
    export FT_PROFILE_DIR="$(native_path "$work")/profiles"
    export FT_ALLOWED_ORIGINS="http://127.0.0.1:$port"
    export FT_FORGE_ASSETS_DIR="$(native_path "$repo/vendor/forge/forge-gui")"
    exec mvn -q -B exec:exec@gateway
) >>"$out/gateway.log" 2>&1 &
pid=$!
ready=""
for _ in $(seq 1 120); do
    if curl -s -o /dev/null "http://127.0.0.1:$port/console/"; then ready=yes; break; fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
done
if [ -z "$ready" ]; then
    echo "error: the gateway did not start:"
    tail -20 "$out/gateway.log"
    exit 1
fi

echo "playing ..."
cp "$scene" "$spec"
(
    cd "$repo/apps/web" || exit 1
    export FT_SCENE_URL="http://127.0.0.1:$port" FT_SCENE_OUT="$(native_path "$out")"
    npx playwright test -c e2e/scene.config.ts "$(basename "$spec")"
) >"$out/playwright.log" 2>&1
code=$?
esc="$(printf '\033')" # the sed of macOS does not know \x1b
sed "s/$esc\[[0-9;]*m//g" "$out/playwright.log" | cut -c1-400 | tail -40
echo "output: $(native_path "$out")"
ls "$out" | grep -E '\.(webp|png|jpg)$'
exit "$code"
