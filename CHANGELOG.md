# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Hosting (phase 006): `scripts/host.sh` lets friends play from home through a Cloudflare Quick Tunnel to the owner's machine. It builds everything, opens the tunnel, starts the gateway with the tunnel address as allowed origin, prints the address and reports when it is reachable; Ctrl+C stops tunnel and gateway.
- The gateway serves the built web client at `/` (setting `FT_WEB_DIR`, default `../web/dist`), so page and WebSocket share one port and origin.
- Rooms (phase 005): play a friend in the browser. Create a room, share the six-character invite code, the friend joins; both check their deck in the lobby and get ready. The game against the AI runs through a room too.
- Reconnect: each seat has a session token (kept per browser tab, stored only as SHA-256 on the gateway). After a lost connection or a page reload the client resumes its seat and gets state, prompt, buttons and open questions again; the opponent sees "disconnected". A player who does not come back within `FT_RECONNECT_GRACE_SECONDS` concedes.
- Protocol version 3: `createRoom`, `joinRoom`, `resume`, `setDeck`, `setReady`, `leaveRoom` and `joined`, `room`, `deckResult`.
- Gateway limits: rate limit per connection, heartbeat timeout, maximum number of rooms, removal of idle lobbies and finished rooms. Settings `FT_RECONNECT_GRACE_SECONDS`, `FT_RATE_LIMIT_PER_SECOND`, `FT_RATE_LIMIT_BURST`, `FT_HEARTBEAT_TIMEOUT_SECONDS`, `FT_MAX_ROOMS`, `FT_ROOM_IDLE_TIMEOUT_SECONDS`, `FT_ROOM_FINISHED_TTL_SECONDS`, and a test that keeps `Config` and `.env.example` in sync.
- Gateway tests for two humans in one room (hidden information for both, reconnect, concede, grace period) and for rooms, codes, tokens and limits.
- Playwright smoke test (`npm run e2e -w @forge-table/web`) and CI job `e2e`: two browsers create/join a room and play up to the first turn.
- Web client (phase 004): play a whole game against the Forge AI in the browser. Start page with name and deck lists, game table (players, battlefield, hand, graveyard/exile, stack, turn and phase, mana pool), text cards with card backs for hidden cards, prompt bar with Forge's buttons, dialogs for every request kind, game-over screen, undo and concede, German/English language switch.
- Web client settings `VITE_GATEWAY_URL` and `VITE_PING_INTERVAL_MS` (`apps/web/.env.example`).
- Gateway (phase 003): WebSocket endpoint `/ws` speaking the JSON protocol (version 2); one human plays against the Forge AI. Reuses Forge's `ProtocolGuiGame` with an own JSON transport; game state is a per-player filtered snapshot of Forge's `GameView`.
- Protocol types in `packages/protocol` with typed fixtures shared by the TypeScript and Java contract tests.
- Test console page served by the gateway at `/`.
- End-to-end test playing a full game through the gateway, and a hidden-information test.
- `ci-watch` skill (`.claude/skills/ci-watch/`) that waits for the CI run of the current commit and prints a compact result.
- Settings `FT_HOST`, `FT_PORT`, `FT_ALLOWED_ORIGINS`, `FT_MAX_MESSAGE_BYTES`, `FT_REPLY_TIMEOUT_SECONDS`, `FT_AI_DECK`.

### Changed
- The test console moved from `/` to `/console/`.
- The web client connects to `/ws` on its own host by default (`wss://` on https); the Vite dev server forwards `/ws` to the gateway. `VITE_GATEWAY_URL` is only an override now.
- Forge is pinned to its latest release tag `forge-2.0.16` instead of a `master` commit (`forge.version` 2.0.16). `scripts/build-forge.sh` reads the version from the tagged POM. The gateway sends no `state` before Forge has assigned the seat its player (Forge 2.0.16 pushes the game view once earlier). Requests that only exist after 2.0.16 (`confirmWithCards`, planar dice result) are no longer mapped.
- `PROTOCOL_VERSION` is 3. `startVsAi` is removed: use `createRoom` with `opponent: "ai"`, then `setDeck` and `setReady`.
- *New game* in the web client leaves the room instead of opening a new connection; a dropped connection no longer ends the game.

### Fixed
- A message sent to a WebSocket that had just dropped could throw a checked `IOException` (from Javalin) into Forge's game thread and end the game.
- Run the AI-vs-AI simulation with `mvn exec:exec@sim` (was `exec:exec`).
- Project documentation and planning are English only.

## [0.1.0] - unreleased

### Added
- Monorepo scaffold: `apps/gateway` (Java 17, Maven), `apps/web` (React + Vite + TypeScript), `packages/protocol`, Forge as git submodule in `vendor/forge`.
- `scripts/build-forge.sh` to install the required Forge modules into the local Maven repository.
- Headless Forge bootstrap (`HeadlessGuiBase`, `ForgeBootstrap`) and plain-text deck lists (`DeckText`, `ForgeDecks`).
- `AiVsAiMain`: runs one AI-vs-AI constructed game without a GUI and prints the result.
- Protocol version contract test between TypeScript and Java.
- GitHub Actions CI for gateway and web.
