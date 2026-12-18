# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Protocol version 3 (phase 005): room messages `createRoom`, `joinRoom`, `resume`, `setDeck`, `setReady`, `leaveRoom` and `joined`, `room`, `deckResult`. The gateway does not handle them yet.
- Settings `FT_RECONNECT_GRACE_SECONDS`, `FT_RATE_LIMIT_PER_SECOND`, `FT_RATE_LIMIT_BURST`, `FT_HEARTBEAT_TIMEOUT_SECONDS`, `FT_MAX_ROOMS`, `FT_ROOM_IDLE_TIMEOUT_SECONDS`, `FT_ROOM_FINISHED_TTL_SECONDS` (not used yet), and a test that keeps `Config` and `.env.example` in sync.
- Web client (phase 004): play a whole game against the Forge AI in the browser. Start page with name and deck lists, game table (players, battlefield, hand, graveyard/exile, stack, turn and phase, mana pool), text cards with card backs for hidden cards, prompt bar with Forge's buttons, dialogs for every request kind, game-over screen, undo and concede, German/English language switch.
- Web client settings `VITE_GATEWAY_URL` and `VITE_PING_INTERVAL_MS` (`apps/web/.env.example`).
- Gateway (phase 003): WebSocket endpoint `/ws` speaking the JSON protocol (version 2); one human plays against the Forge AI. Reuses Forge's `ProtocolGuiGame` with an own JSON transport; game state is a per-player filtered snapshot of Forge's `GameView`.
- Protocol types in `packages/protocol` with typed fixtures shared by the TypeScript and Java contract tests.
- Test console page served by the gateway at `/`.
- End-to-end test playing a full game through the gateway, and a hidden-information test.
- `ci-watch` skill (`.claude/skills/ci-watch/`) that waits for the CI run of the current commit and prints a compact result.
- Settings `FT_HOST`, `FT_PORT`, `FT_ALLOWED_ORIGINS`, `FT_MAX_MESSAGE_BYTES`, `FT_REPLY_TIMEOUT_SECONDS`, `FT_AI_DECK`.

### Changed
- `PROTOCOL_VERSION` is 3; `startVsAi` is deprecated and will be replaced by `createRoom` with `opponent: "ai"`.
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
