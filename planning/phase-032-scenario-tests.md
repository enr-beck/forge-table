# Phase 032 – Scenario tests from Forge game states

## Scope
The gateway game tests play from decks and seeds, so many of Forge's decisions are never reached (JaCoCo survey 2026-12-19:
modal spells, X costs, "may" triggers, kicker, colour/name/type choices, coin flips, stack targets, …). A test that starts
from an exact board reaches each decision in a few seconds, deterministically.

- **Harness:** a game can start from a Forge game-state file (`forge.game.GameState`, the format of Forge's puzzles).
  Test state files under `apps/gateway/src/test/resources/scenarios/*.txt`.
- **Scenario tests:** one small test per decision: the request the browser gets (kind, options, hidden info) and that
  the answer changes the game as expected.
- **RequestMapper routes never run:** `confirm`, `showConfirmDialog`, `showOptionDialog`, `showInputDialog`,
  `chooseSingleEntityForEffect`, `chooseEntitiesForEffect`, error paths of `assignGenericAmount`.
- **JaCoCo before/after** in this file.

Out of scope: a puzzle mode for players (goals, puzzle list in the client).

## Decisions
- **Start state = setting `FT_START_STATE`** (path to a state file, default empty = normal game). Same mechanism for
  tests (`GatewaySettings.startState`) and for `browser-check` scenes. A game started that way uses Forge's game type
  `Puzzle` (Forge then skips the mulligan and the first player is seat 0) and starting hands of 0 cards; the state file
  replaces every zone.
- **Where `applyToGame` runs:** in `HostedMatch.setStartGameHook`, i.e. on Forge's game thread inside
  `PhaseHandler.setupFirstTurn`, before anyone gets priority – as Forge's own puzzle mode does. Details in
  `planning/learnings/gateway-tests.md`.
- **No rules logic:** the gateway only hands the file to Forge; the tests ask Forge's decisions through the normal
  protocol.
- **Protocol:** unchanged (unless a scenario shows a missing piece; then logged below).

## Work packages
- [ ] Gateway: `FT_START_STATE` (Config, `.env.example`, `GatewaySettings`), Room applies the state on the game thread
- [ ] Test harness: `Scenario` helper (start from a state file, TestClient helpers), learnings note
- [ ] Common scenarios: modal spell, X cost / choose a number, "may" trigger, kicker/buyback
- [ ] RequestMapper routes never run (unit tests where Forge never calls them in a game)
- [ ] More scenarios: colour, card name, creature type, sacrifice, coin flip, split/MDFC/adventure, flashback,
      planeswalker/battle attack, damage order, mana pool, counterspell on the stack, undo, convoke, trigger order
- [ ] JsonGuiRemote paths: reply timeout fallback, resend after reconnect, error notices
- [ ] Every new game test with several `-Dtest.seed` values; `check.sh full`; CI green
- [ ] `browser-check` skill: note that state files work as scenes
- [ ] JaCoCo before/after
- [ ] `CHANGELOG.md` only if something user-visible changes; `docs/hosting.md` for the new setting

## Status log
- 2026-12-19: Phase created.

## Open items
- 
