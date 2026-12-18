# Phase 005 – Rooms: human vs human, reconnect

## Scope
Two friends play each other in the browser: one creates a room and shares its invite code, the other joins with it. A lost connection can be resumed without losing the game. The game against the AI runs through the same room flow.

- Room = one match for two seats. Creator chooses the opponent: another human (invite code) or the Forge AI.
- Lobby: both players see the room code, each other's name and ready state; each enters a deck as text list and marks ready. The game starts when both seats are ready (vs AI: when the creator is ready).
- Deck import as text list as before (`DeckText`/`ForgeDecks`); unknown card names are reported back in the lobby before the game starts. The last deck is remembered in the browser.
- Reconnect: each seat gets a session token; after a lost connection the client resumes its seat with the token and receives the current state, prompt, buttons and any open request again.
- Security: invite codes, origin check (exists), message size (exists), rate limit per connection, heartbeat timeout, limits on rooms, room idle timeout. All limits via `FT_` settings.
- One Playwright smoke test: two browser clients create/join a room and play up to the first turn. Runs in CI against the real gateway.

Out of scope: more than two players, spectators, card images, timers, persistent rooms across gateway restarts.

## Decisions
- **No Forge patch needed.** `HostedMatch.startMatch` wires one `IGuiGame` per human `RegisteredPlayer` (`guis` map) and opens each GUI with its own `PlayerView` – the same path Forge's own network server uses with `ProtocolGuiGame`. So two `ProtocolGuiGame`s (one per seat) in one `HostedMatch` give each seat its own filtered view; `HiddenInfoTest` is extended to two humans.
- **Connection ≠ player.** New classes: `Room` (code, seats, lifecycle, the `HostedMatch`), `Seat` (name, deck, ready, token hash, `JsonGuiRemote`, action thread, current connection or none), `RoomRegistry` (code → room, token hash → seat, limits, cleanup). `Session` shrinks to "one WebSocket connection, maybe attached to a seat".
- **The remote outlives the connection.** `JsonGuiRemote` sends through a swappable outbox owned by the seat. While no connection is attached, messages are dropped (not queued); on resume the seat sends a fresh snapshot: `state`, last `prompt`, last `buttons`, the open `request` (same `requestId`). The seat remembers those last messages for that.
- **Disconnect during a game:** open requests stay open (Forge keeps waiting, reply timeout still applies); the opponent's `room` message shows the seat with `connected: false` (web: banner). After `FT_RECONNECT_GRACE_SECONDS` (default 120) without resume, the seat concedes via its `IGameController` (Forge decides the outcome); then every open request in the room is answered with its fallback (`requestCancelled` to the browsers), because a game thread blocked in one of our questions would otherwise never see the concede. Decided by the owner on 2026-12-18.
- **vs AI uses rooms too** (owner, 2026-12-18): `createRoom` with `opponent: "ai"` (optional AI deck, checked at creation). One flow, reconnect also works against the AI. `startVsAi` is removed → `PROTOCOL_VERSION` 3. The web client sends the deck right after `joined` and, vs AI, `setReady` as soon as the deck is accepted.
- **Invite codes:** 6 characters from an alphabet without look-alikes (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), `SecureRandom`, case-insensitive input. Unknown code, full room and AI room all answer `room_not_found` (no hint which).
- **Session tokens:** 32 random bytes (`SecureRandom`), base64url, sent in `joined` (again on every resume). The gateway stores only the SHA-256 hash. The client keeps the token in `sessionStorage` (per tab, so two tabs can be two players for local testing) and sends `resume` on every (re)connect. Tokens die with the room or with `leaveRoom`. A second connection resuming the same seat replaces the first (`error` `replaced`, close).
- **Rate limit:** token bucket per connection (`FT_RATE_LIMIT_PER_SECOND`, `FT_RATE_LIMIT_BURST`), checked for every frame before parsing; over the limit → `error` `rate_limited`; after as many rejected messages as the burst size → close 1008. A wrong code or token costs one extra token.
- **Heartbeat:** the client pings every 15 s; the gateway closes a connection without any message for `FT_HEARTBEAT_TIMEOUT_SECONDS` (default 45) with 1001, checked every timeout/3 seconds. The client reconnects and resumes. Javalin's automatic WebSocket pings stay.
- **Limits:** `FT_MAX_ROOMS` (default 20), `FT_ROOM_IDLE_TIMEOUT_SECONDS` (lobby without activity, default 1800), finished rooms are removed after `FT_ROOM_FINISHED_TTL_SECONDS` (default 300); a lobby nobody sits in is removed at once. Cleanup runs every 10 s. Defaults only in `Config` and `.env.example`.
- **Settings as one value:** `GatewaySettings` (record) is built from `Config` in `GatewayMain`; tests build their own (e.g. a 2 s grace period) instead of setting environment variables.
- **Locking:** `Room` methods are `synchronized`; Forge calls that take long or call back (starting the match, conceding) run outside the lock – the match starts on a short-lived thread, concede on the seat's action thread. Player names are made unique per room (`Alex`, `Alex 2`), because Forge tells players apart by name.
- **Send errors never reach Forge:** `GatewayServer.send` catches every exception. Javalin (Kotlin) can throw a checked `IOException` from `WsContext.send` without declaring it when the connection has just dropped; before, it ended the game thread (bug since phase 003, found by the grace-period test).
- **Playwright:** one test in `apps/web/e2e/`, two browser contexts, Playwright's `webServer` starts the gateway (`mvn -q -B compile exec:exec@gateway`) and the Vite dev server (reused locally if already running). Both browsers answer Forge's opening questions with the first offered answer until both are in turn ≥ 1. CI job `e2e` (Java + Node + Chromium). Vitest only picks up `src/**/*.test.ts(x)`.

## Protocol (version 3)
Fixed in `packages/protocol/src/messages.ts` and `forgetable.gateway.protocol`, covered by fixtures and the contract test.
- Client → server, new: `createRoom {playerName, opponent: "human" | "ai", aiDeck}`, `joinRoom {code, playerName}`, `resume {token}`, `setDeck {deck}`, `setReady {ready}`, `leaveRoom`.
- Server → client, new: `joined {roomCode, seat, token}`, `room {code, phase: "lobby" | "playing" | "finished", seats}` with `SeatState {seat, kind: "human" | "ai", name | null, ready, connected, deckOk}`, `deckResult {ok, cardCount, text | null}`.
- Unchanged: game messages (`state`, `prompt`, `buttons`, `request`, …), `action`, `reply`, `ping`/`pong`.
- Removed: `startVsAi` (was kept as deprecated until the gateway ran vs AI through rooms).
- New error codes: `room_not_found`, `too_many_rooms`, `invalid_deck`, `invalid_token`, `already_in_room`, `no_room`, `no_deck`, `not_in_lobby`, `replaced`, `room_closed`, `rate_limited`, `start_failed`.

## Work packages
- [x] Phase file, plan.md, CLAUDE.md push exception for `phase-005`
- [x] Protocol v3: TS types, fixtures, Java records, contract test
- [x] `Config`: new `FT_` settings + `.env.example`
- [x] Gateway: `RoomRegistry`, `Room`, `Seat`; `Session` attaches to a seat; swappable outbox in `JsonGuiRemote`
- [x] Gateway: two humans in one `HostedMatch`; vs AI through rooms; remove `startVsAi`
- [x] Gateway: resume with token (snapshot of state/prompt/buttons/request), grace period → concede
- [x] Gateway: rate limit, heartbeat timeout, room limits and cleanup
- [x] Gateway tests: `RoomGameTest` (two humans, hidden info for both seats, resume, concede, grace period, wrong token/code), `RoomRegistryTest`, `RateLimiterTest`; `GameHarness` split into `TestClient` + scenarios
- [x] Web: start page (create/join/vs AI), lobby (code to copy, seats, deck, ready), deck result, last deck in `localStorage`
- [x] Web: token in `sessionStorage`, resume after reconnect or reload, opponent disconnected banner, session-lost dialog
- [x] Web tests (reducer for room messages, lobby, join, resume), i18n de/en
- [x] Playwright smoke test + CI job `e2e`
- [x] Full runs + CI, README (play with friends), CHANGELOG

## Status log
- 2026-12-18: Phase started on branch `phase-005` (from `main` 75afd3c). Checked `HostedMatch`: several `ProtocolGuiGame` humans are supported, no Forge patch needed. Owner decisions: grace period then concede; vs AI through rooms (`startVsAi` removed); free pushes to `phase-005`.
- 2026-12-18: Protocol v3 done: room messages on both sides, `PROTOCOL_VERSION` 3, fixtures regenerated. Typecheck, Vitest (5 + 56) and `ProtocolContractTest` (5) green locally.
- 2026-12-18: Settings added to `Config` and `.env.example`: `FT_RECONNECT_GRACE_SECONDS` 120, `FT_RATE_LIMIT_PER_SECOND` 20, `FT_RATE_LIMIT_BURST` 40, `FT_HEARTBEAT_TIMEOUT_SECONDS` 45, `FT_MAX_ROOMS` 20, `FT_ROOM_IDLE_TIMEOUT_SECONDS` 1800, `FT_ROOM_FINISHED_TTL_SECONDS` 300. New limits must be ≥ 1 (`positiveIntEnv`). New `ConfigTest` checks that `Config.java` and `.env.example` list the same settings with the same defaults.
- 2026-12-18: Rooms implemented (gateway + web). Local: gateway 26 tests green (`RoomGameTest` 3 games in ~15 s), Vitest 5 + 67 green. The grace-period test exposed the `IOException` from `WsContext.send` killing the game thread; fixed. CI #50345855008 green.
- 2026-12-18: Playwright smoke test: first version only checked the game table (turn 0 – Forge waits for "who goes first"); extended so both browsers answer with the first offered answer up to turn ≥ 1. Green locally 3× in a row (~20 s incl. gateway start) and in CI (job `e2e`, #50346917358 for the first version).
- 2026-12-18: Final CI #50347852671 green (gateway, web, e2e; smoke test 13 s). **Phase 005 done** on branch `phase-005`, waiting for the merge into `main`.
- 2026-12-18: Merged into `main` (c82a966), CI #50348936361 green (gateway, web, e2e). **Phase 005 closed.**
- 2026-12-18: Another session (hosting planning) added phase 006 *Hosting* to `plan.md` and moved the hosting open item there; committed together with the phase-005 docs.

## Open items
- Phase 004 open items still apply (opponent's face-down cards possibly not clickable, counter names, tapped text cards, reply lifecycle).
- Not yet played by two real people on two machines; the owner's first game with a friend (LAN or tunnel) will show UX follow-ups (lobby texts, disconnect banner).
- The heartbeat close and the rate-limit close are not covered by an automated test (they need either long waits or a flood of messages); checked by reading the code. Add tests if they ever misbehave.
- `HostedMatch` is not stopped explicitly when a room is removed: a finished game's thread has ended by then; a lobby has no match. If rooms are ever removed while playing (they are not now), add a proper stop.
- Public hosting (TLS, reverse proxy, which origin) is not part of this phase; friends play on the owner's machine or a LAN/tunnel for now. Moved to phase 006; options and the ruled-out 1 GB server are in `plan.md` → *Hosting*.
