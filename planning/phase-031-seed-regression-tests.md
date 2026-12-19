# Phase 031 – Regression tests from seeds

## Scope
Phase 030 showed that a seed alone repeats an AI-vs-AI game. This phase uses that for tests: any change in how Forge or the gateway plays should show up as a failing test with the first line that differs.

- **Golden logs:** for a few seeds the whole game log (format of phase 030) is checked in under `apps/gateway/src/test/resources/sim-golden/`.
- **Test:** `AiVsAiGoldenTest` plays each seed again and compares line by line; `-Dsim.golden.update=true` writes the logs again.

Out of scope: games with people or `TestClient` bots (several threads draw from Forge's one random generator, so a seed and the clicks do not repeat such a game), spectators.

## Decisions
- **Golden logs instead of hand-picked events** (owner's choice pending on the decision card, started with the recommended option): catches every change without writing checks by hand; after a Forge update the logs are written again and the diff shows what changed.
- **Seeds 101, 202, 303** with the backup decks red-aggro vs green-stompy: both decks win at least once, games of 11–17 turns, about 3 s each.
- **Protocol:** unchanged.

## Work packages
- [x] `AiVsAiGoldenTest` + three golden logs; checked that a changed line fails with a clear message, also on one CPU
- [x] `docs/development.md`, `CHANGELOG.md`, Forge update step in `learnings/forge.md`
- [x] README screenshots: no web client change

## Status log
- 2026-12-19: Phase created on the owner's request ("use the seed for tests"). Test green locally, also with `taskset -c 2`; a tampered golden line fails at that line.

## Open items
- More deck pairs (e.g. the sample decks in `decks/`) if wanted.
