# Phase 030 – AI-vs-AI game log and seed check

## Scope
The AI-vs-AI simulator took a seed but printed only the result, and nobody had checked that a seed really repeats a game. Goal: a game log to read and compare, and a test that proves the seed is enough.

- **Log:** `-Dsim.log=<file>` writes Forge's whole game log as JSON Lines (header, one line per entry, result).
- **Test:** `AiVsAiDeterminismTest` plays the same seed twice in one JVM and compares the logs line by line; another seed must give another game.
- **CI:** the simulated game writes its log, uploaded as artifact `sim-game`.

Out of scope: watching AI-vs-AI games in the browser (spectators, backlog), recording and replaying games with people or bots, turning a seed into a regression test (next step, if wanted).

## Decisions
- **Format:** JSON Lines with a `kind` field (`game`, `log`, `result`), Forge's entry type and English message as they are. No time stamps, so the same seed gives the same file (`diff` works).
- **Match duration left out:** Forge logs "Match Duration 0m : 01s" (wall clock); it is dropped from the log, matched via Forge's own text `lblMatchDuration`.
- **Code:** the game moved from `AiVsAiMain` into `AiVsAiGame.play(deck1, deck2, seed, timeout)`, so the test plays the same code as the simulator.
- **Determinism holds without a GUI only:** checked by running the simulator twice in separate JVMs (identical files) and the test on one CPU (`taskset -c 2`). Games with people or bots still depend on thread timing (`learnings/gateway-tests.md`).
- **Protocol:** unchanged.

## Work packages
- [x] Gateway: `AiVsAiGame`, `AiVsAiMain` with `-Dsim.log`, `sim.log` property in `pom.xml`
- [x] Test: `AiVsAiDeterminismTest`
- [x] CI: log of the simulated game as artifact
- [x] `CHANGELOG.md`, `docs/development.md`
- [x] README screenshots: no web client change, nothing to check

## Status log
- 2026-12-19: Phase created on the owner's request. Seed 4242: two simulator runs in separate JVMs gave identical 348-line logs; seed 4243 a different game. `AiVsAiDeterminismTest` green locally (also with `taskset -c 2`).

## Open items
- Optional next step: turn interesting seeds into regression tests (seed, decks, expected outcome), or use Forge's game-state files for tests that need one exact situation (not checked yet).
