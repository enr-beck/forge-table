# Phase 006 – Hosting: friends play through a tunnel

## Scope
The owner hosts games on their own Windows machine; friends join from home with nothing but a browser. Reachability through a Cloudflare Quick Tunnel (option A in `plan.md`, *Hosting*).

- The gateway serves the built web client itself: one port (8080), one origin, one tunnel.
- The web client finds the gateway on its own origin (`wss://` behind the tunnel), no build per address.
- One start script for the owner: builds, opens the tunnel, starts the gateway with the tunnel address as allowed origin, prints the address to share; Ctrl+C stops everything (including the Java child process).
- README: "Host a game for friends".

Out of scope: a permanent server (options B/C), own domain or fixed address, access password on top of invite codes, several gateways.

## Decisions
- **Tunnel: Cloudflare Quick Tunnel** (owner, 2026-12-18). `cloudflared tunnel --url http://localhost:8080`: no account, no domain, TLS by Cloudflare. The address (`https://<random>.trycloudflare.com`) changes on every start; the owner sends it to the friends each time. `cloudflared` is already installed on the owner's machine.
- **Work directly on `main`** (owner, 2026-12-18). No phase branch. Pushes to `main` still need the owner's confirmation each time (CLAUDE.md §9).
- **Gateway stays on `127.0.0.1`.** `cloudflared` connects locally; nothing on the machine is opened to the network.
- **One origin.** New setting `FT_WEB_DIR` (default `../web/dist`, relative to `apps/gateway`): the gateway serves that directory at `/` (Javalin static files, `Location.EXTERNAL`). If it does not exist, the gateway logs a hint (`npm run build -w @forge-table/web`) and starts anyway. The test console moves from `/` to `/console/` (classpath `public/console/index.html`).
- **Gateway URL in the web client:** without `VITE_GATEWAY_URL` it is derived from the page: `wss://<host>/ws` on https, `ws://<host>/ws` on http. `VITE_GATEWAY_URL` stays as an override. The Vite dev server proxies `/ws` to `127.0.0.1:8080` (WebSocket proxy; not `localhost`, which Node may resolve to IPv6 `::1`), so dev and the hosted build use the same rule; the browser's origin stays `http://localhost:5173` (already allowed).
- **Allowed origins:** the start script passes `FT_ALLOWED_ORIGINS=<tunnel address>,http://localhost:8080` to the gateway. Order: start `cloudflared` first, read the address from its output, then start the gateway.
- **Address is printed at once, reachability reported later:** a new Quick Tunnel name took 2 to 7 minutes to appear in public DNS. The script prints the address immediately, then checks for up to 10 minutes (DNS-over-HTTPS) and prints "reachable now".
- **Shell scripts keep LF:** new `.gitattributes` (`*.sh text eol=lf`), so `host.sh` also works in Windows checkouts with `core.autocrlf`.
- **Security unchanged:** the random tunnel address plus invite codes, rate limit, `FT_MAX_ROOMS` and heartbeat are enough for a friends-only group. No extra access password in this phase.

## Work packages
- [x] Phase file, `plan.md` index, CLAUDE.md (phase-005 push exception removed)
- [x] Gateway: `FT_WEB_DIR` in `Config` + `.env.example`; serve the web build at `/`; test console to `/console/`
- [x] Gateway test: `/` serves `index.html` from a temporary `FT_WEB_DIR`, `/console/` serves the console, missing directory does not stop the start
- [x] Web: gateway URL derived from `location` when `VITE_GATEWAY_URL` is unset (+ Vitest); Vite dev proxy for `/ws`; `.env.example`
- [x] Script `scripts/host.sh` (Git Bash): build web + gateway, start tunnel, read address, start gateway, print address, stop everything on Ctrl+C
- [x] Try it for real: the owner opened and used the tunnel address (2026-12-18: "works")
- [x] README (host a game), CLAUDE.md quick reference, CHANGELOG, learnings
- [x] Full runs + CI

## Status log
- 2026-12-18: Phase file created. Owner decisions: Cloudflare Quick Tunnel; work directly on `main`. Forge now on release tag `forge-2.0.16` (done before this phase, CI #50352298251 green).
- 2026-12-18: Gateway serves the web build (`FT_WEB_DIR`, `StaticFilesTest`), console at `/console/`; web client derives `/ws` from the page, Vite proxies `/ws` (Playwright smoke test green through the proxy). `scripts/host.sh` written. Real tunnel check from this machine: page and `/console/` 200 through the tunnel, WebSocket over `wss://` gets `welcome`, foreign origin rejected; TERM stops tunnel, gateway and its java.exe. New tunnel names took 2–7 minutes in public DNS, so the script prints the address at once and reports reachability later. Owner tested through the tunnel: works.
- 2026-12-18: Full runs green locally (gateway `clean test`, typecheck, Vitest 5 + 69, Playwright). Fixed on the way: `host.sh` printed a false "not reachable" warning after Ctrl+C (cleanup now exits); protocol fixture test failed locally on Windows because of CRLF checkouts (`.gitattributes`). Committed as `cf9c131` on `main`, CI #50360998335 green. **Phase 006 done.**
