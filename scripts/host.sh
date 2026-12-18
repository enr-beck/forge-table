#!/usr/bin/env bash
# Hosts a game for friends from this machine (phase 006):
#   1. builds the web client and the gateway,
#   2. opens a Cloudflare Quick Tunnel to the gateway (new random https://….trycloudflare.com address each run),
#   3. starts the gateway with that address as allowed origin; the gateway serves page and WebSocket on port 8080,
#   4. prints the address to send to your friends.
# Ctrl+C stops tunnel and gateway (including the gateway's Java process).
#
# Needs on PATH: npm, mvn + JDK 17, cloudflared. Run from Git Bash:
#   cd <repo> && ./scripts/host.sh
# Any other FT_* setting (see .env.example) can be exported before; FT_ALLOWED_ORIGINS is set here.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
port="${FT_PORT:-8080}"
logdir="$(mktemp -d)"
tunnel_pid=""
gateway_pid=""

for tool in npm mvn java cloudflared curl; do
    command -v "$tool" >/dev/null || { echo "error: '$tool' not found on PATH (see planning/learnings.md)" >&2; exit 1; }
done
if curl -s -o /dev/null "http://127.0.0.1:$port/"; then
    echo "error: port $port is already in use. Stop the other gateway first." >&2
    exit 1
fi

# Stops the processes this script started. On Windows, stopping Maven leaves the gateway's own java.exe
# running (planning/learnings.md), so the process tree is ended with taskkill and the port is checked.
stop_all() {
    trap - INT TERM EXIT
    echo
    echo "Stopping tunnel and gateway ..."
    for pid in "$gateway_pid" "$tunnel_pid"; do
        [ -n "$pid" ] || continue
        if [ -r "/proc/$pid/winpid" ] && command -v taskkill >/dev/null; then
            taskkill //F //T //PID "$(cat "/proc/$pid/winpid")" >/dev/null 2>&1 || true
        fi
        kill "$pid" 2>/dev/null || true
    done
    if [ -n "$gateway_pid" ] && command -v powershell >/dev/null; then
        powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id \$_.OwningProcess -Force }" >/dev/null 2>&1 || true
    fi
    echo "Stopped. Logs: $logdir"
    exit 0
}
trap stop_all INT TERM EXIT

echo "[1/4] Building the web client ..."
(cd "$repo" && npm run build -w @forge-table/web 2>&1 | tail -5)

echo "[2/4] Compiling the gateway ..."
(cd "$repo/apps/gateway" && mvn -q clean compile 2>&1 | tail -20)

echo "[3/4] Opening the tunnel ..."
cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$port" >"$logdir/tunnel.log" 2>&1 &
tunnel_pid=$!
url=""
for _ in $(seq 1 60); do
    url="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$logdir/tunnel.log" | head -1 || true)"
    [ -n "$url" ] && break
    kill -0 "$tunnel_pid" 2>/dev/null || break
    sleep 1
done
if [ -z "$url" ]; then
    echo "error: no tunnel address from cloudflared. Its output:" >&2
    tail -20 "$logdir/tunnel.log" >&2
    exit 1
fi

echo "[4/4] Starting the gateway (Forge needs a few seconds to load) ..."
(cd "$repo/apps/gateway" && FT_ALLOWED_ORIGINS="$url,http://localhost:$port,http://127.0.0.1:$port" \
    mvn -q exec:exec@gateway >"$logdir/gateway.log" 2>&1) &
gateway_pid=$!
for _ in $(seq 1 120); do
    curl -s -o /dev/null "http://127.0.0.1:$port/console/" && break
    kill -0 "$gateway_pid" 2>/dev/null || { echo "error: gateway stopped. Its output:" >&2; tail -20 "$logdir/gateway.log" >&2; exit 1; }
    sleep 1
done
if [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/")" != 200 ]; then
    echo "warning: the gateway serves no web client at /. Check FT_WEB_DIR." >&2
fi

echo
echo "  Address for your friends:  $url"
echo "  (you can play at the same address or at http://localhost:$port)"
echo "  Ctrl+C stops everything. Logs: $logdir"
echo

# A new tunnel name takes 2 to 7 minutes (seen so far) to appear in public DNS. Check through
# DNS-over-HTTPS, so the answer does not depend on the local DNS caches of this machine and the router.
echo "Waiting until the address is reachable (usually 2-7 minutes) ..."
reachable=""
for _ in $(seq 1 200); do
    code="$(curl -s --doh-url https://cloudflare-dns.com/dns-query -o /dev/null -w "%{http_code}" "$url/console/" || true)"
    [ "$code" = 200 ] && { reachable=yes; break; }
    kill -0 "$gateway_pid" 2>/dev/null || break
    sleep 3
done
if [ -n "$reachable" ]; then
    echo "  OK: $url is reachable now. Send it to your friends."
else
    echo "warning: $url is still not reachable after 10 minutes. Stop with Ctrl+C and start again." >&2
fi
wait "$gateway_pid" || true
