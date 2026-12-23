# Phase 072 – Board limit

## Scope
Tokens that double each other (27 *Doubling Seasons*: one copy becomes 2^27) keep Forge in a single effect without end and fill the memory all games share. The fuzz bot conceded at 150 permanents (PR 106), real games had no limit.

- **Limit:** more than `FT_MAX_PERMANENTS` (500) for one player ends the game in a draw; a warning at more than half.
- **AI:** the same limit in the copies of the game Forge's AI thinks in.

Out of scope: a limit for subgames (*Shahrazad*), for AI-vs-AI simulations (they have a time limit), and for a long stack.

## Decisions
- **Draw with a warning** (owner, 2026-12-22, over "largest board wins", "largest board loses" and "no result"): Magic also ends unstoppable loops in a draw, and nobody is favoured.
- **500 per player:** measured with one own-made board of Soldier tokens (cloud workspace, 2 GB heap, one run): with 269 permanents a round against the AI took 0.6 s, with 525 7 s, with 781 9 s; memory grew by about 0.2 MB per token.
- **How the end gets into a running effect:** `BoardGuard` listens to Forge's events and throws an `Error`, the only thing Guava's event bus passes on. To catch it, the gateway plays Forge's main loop itself at the end of the start-game hook (`planning/learnings/forge.md`).
- **The AI's copies:** `GuardedAi` replaces Forge's AI lobby player, because Forge builds every copy with it. An `OutOfMemoryError` there makes Forge give up the try-out and choose without it.
- **Protocol:** new message `boardLimit` {reached, playerName, permanents, limit}, to players and spectators. The size of a battlefield is public.

## Work packages
- [x] Gateway: `BoardGuard`, `GuardedAi`, `FT_MAX_PERMANENTS`; `BoardLimitTest`, next game of a match in `BestOfThreeTest`
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: warning (stays until closed), reason in the end-of-game dialog
- [x] Scenario: `./scripts/dev.sh --scenario try-huge-board`
- [x] `CHANGELOG.md`, `docs/hosting.md`, `docs/playing.md`, `.env.example`
- [x] README screenshots: this phase changes none of the views they show (whether earlier phases made one outdated was not checked)

## Status log
- 2026-12-22: Phase created and built; all 336 gateway tests green, warning and end dialog looked at in the browser. Main merged (phase 071), numbers 072 and protocol 65 confirmed.

## Open items
- None.
