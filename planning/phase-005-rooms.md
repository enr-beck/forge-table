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
- **Disconnect during a game:** open requests stay open (Forge keeps waiting, reply timeout still applies); the opponent gets a `notice`/seat status "disconnected". After `FT_RECONNECT_GRACE_SECONDS` (default 120) without resume, the seat concedes via its `IGameController` (Forge decides the outcome). Decided by the owner on 2026-12-18.
- **vs AI uses rooms too** (owner, 2026-12-18): `createRoom` with `opponent: "ai"` (optional AI deck). One flow, reconnect also works against the AI. `startVsAi` is removed → `PROTOCOL_VERSION` 3.
- **Invite codes:** 6 characters from an alphabet without look-alikes (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), `SecureRandom`, case-insensitive input. Unknown or full room → `error` `room_not_found` / `room_full` (no hint which).
- **Session tokens:** 32 random bytes (`SecureRandom`), base64url, sent once to the client in `joined`. The gateway stores only the SHA-256 hash. The client keeps the token in `sessionStorage` (per tab, so two tabs can be two players for local testing). Tokens die with the room.
- **Rate limit:** token bucket per connection (`FT_RATE_LIMIT_PER_SECOND`, `FT_RATE_LIMIT_BURST`); over the limit → `error` `rate_limited`, repeated → close 1008. Join attempts with wrong codes count double against brute force.
- **Heartbeat:** the client already pings every 15 s; the gateway closes a connection without any message for `FT_HEARTBEAT_TIMEOUT_SECONDS` (default 45). Javalin's automatic WebSocket pings stay.
- **Limits:** `FT_MAX_ROOMS` (default 20), `FT_ROOM_IDLE_TIMEOUT_SECONDS` (lobby without activity, default 1800), finished rooms are removed after `FT_ROOM_FINISHED_TTL_SECONDS` (default 300). Defaults only in `Config` and `.env.example`.
- **Playwright:** one test in `apps/web/e2e/`, two browser contexts, against a gateway started by the test setup (`mvn -q compile exec:exec@gateway`) and the Vite dev server. New CI job `e2e` (Java + Node). Bots don't play a whole game; the test stops when both see turn 1 and one of them has a prompt.

## Protocol (version 3)
Fixed in `packages/protocol/src/messages.ts` and `forgetable.gateway.protocol`, covered by fixtures and the contract test.
- Client → server, new: `createRoom {playerName, opponent: "human" | "ai", aiDeck}`, `joinRoom {code, playerName}`, `resume {token}`, `setDeck {deck}`, `setReady {ready}`, `leaveRoom`.
- Server → client, new: `joined {roomCode, seat, token}`, `room {code, phase: "lobby" | "playing" | "finished", seats}` with `SeatState {seat, kind: "human" | "ai", name | null, ready, connected, deckOk}`, `deckResult {ok, cardCount, text | null}`.
- Unchanged: game messages (`state`, `prompt`, `buttons`, `request`, …), `action`, `reply`, `ping`/`pong`.
- `startVsAi` stays in the protocol (marked deprecated) so the gateway, `GameHarness` and the web client keep working; it is removed in the work package that runs vs AI through rooms. Until rooms exist, the gateway answers the new client messages with `error` `not_supported` and the web reducer ignores the new server messages.

## Work packages
- [x] Phase file, plan.md, CLAUDE.md push exception for `phase-005`
- [x] Protocol v3: TS types, fixtures, Java records, contract test
- [x] `Config`: new `FT_` settings + `.env.example`
- [ ] Gateway: `RoomRegistry`, `Room`, `Seat`; `Session` attaches to a seat; swappable outbox in `JsonGuiRemote`
- [ ] Gateway: two humans in one `HostedMatch`; vs AI through rooms; remove `startVsAi`
- [ ] Gateway: resume with token (snapshot of state/prompt/buttons/request), grace period → concede
- [ ] Gateway: rate limit, heartbeat timeout, room limits and cleanup
- [ ] Gateway tests: two-human game via `GameHarness`, `HiddenInfoTest` for both seats, resume test, room/code/token tests
- [ ] Web: lobby (create/join, code to copy, seats, deck, ready), deck result, last deck in `localStorage`
- [ ] Web: token in `sessionStorage`, resume after reconnect, opponent disconnected status
- [ ] Web tests (reducer for new messages, lobby), i18n de/en
- [ ] Playwright smoke test + CI job `e2e`
- [ ] Full runs + CI, README (play with friends), CHANGELOG

## Status log
- 2026-12-18: Phase started on branch `phase-005` (from `main` 75afd3c). Checked `HostedMatch`: several `ProtocolGuiGame` humans are supported, no Forge patch needed. Owner decisions: grace period then concede; vs AI through rooms (`startVsAi` removed); free pushes to `phase-005`.
- 2026-12-18: Protocol v3 done: room messages on both sides, `PROTOCOL_VERSION` 3, fixtures regenerated. Typecheck, Vitest (5 + 56) and `ProtocolContractTest` (5) green locally.
- 2026-12-18: Settings added to `Config` and `.env.example`: `FT_RECONNECT_GRACE_SECONDS` 120, `FT_RATE_LIMIT_PER_SECOND` 20, `FT_RATE_LIMIT_BURST` 40, `FT_HEARTBEAT_TIMEOUT_SECONDS` 45, `FT_MAX_ROOMS` 20, `FT_ROOM_IDLE_TIMEOUT_SECONDS` 1800, `FT_ROOM_FINISHED_TTL_SECONDS` 300. New limits must be ≥ 1 (`positiveIntEnv`). New `ConfigTest` checks that `Config.java` and `.env.example` list the same settings with the same defaults.

## Open items
- Phase 004 open items still apply (opponent's face-down cards possibly not clickable, counter names, tapped text cards, reply lifecycle).
- Public hosting (TLS, reverse proxy, which origin) is not part of this phase; friends play on the owner's machine or a LAN/tunnel for now. Decide before the first remote game.
