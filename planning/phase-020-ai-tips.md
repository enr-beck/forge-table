# Phase 020 – Tips from the AI

## Scope
A friend who does not know the game well has nobody to ask during a game. A *Tip* button shows what Forge's AI would do next in their place, in games against people as well as against the AI.

- **Gateway:** asks Forge's AI on request and passes on its choice, nothing else.
- **Web:** highlights the card and shows a short text, also for "play nothing, pass". Nothing is played automatically.
- **When:** only on request, only in the player's own main phase with an empty stack, without the AI's simulation.

Out of scope (backlog): attacks, blocks, mulligan, targets, answers to the stack.

## Decisions
- **Order:** feasibility first (a tip must not change the game), then the owner decides on hidden information and who may use tips, then protocol and UI.
- **Asking the AI:** `AiController.chooseSpellAbilityToPlay()` under a temporary AI controller (`Player.runWithController`), as Forge's own `askAI` in the cheat menu does. Flat Monte Carlo is switched off for the question (it plays copies of the game).
- **The game stays unchanged:** the bare question does leave traces (`activatingPlayer` and targets of abilities, timestamps, id counters, cached keywords). `AiTips.ask` therefore records the game before and puts it back afterwards with `GameMemento`, the class behind Forge's undo.
- **Random numbers:** the AI draws from `SeededRandom`, not from Forge's generator. The AI thinks on a thread of its own, so the `ThreadLocal` there is now inheritable. Forge also counts all draws and drops the undo history when the count changes; the draws of a tip are taken off again (reflection on `MyRandom.calls`, checked by `AiTipsTest`).
- **Time limit:** `FT_TIP_TIMEOUT_MS`, default 2000. Measured: the AI alone 1 ms (median), 27 ms at most in 126 tips; with recording and putting back 29 ms (median), 159 ms at most in 18 tips. If the AI is stuck, Forge stops its thread up to 2 s after the limit (`Thread.stop`, exists in Java 17, no longer works from Java 20).
- **Hidden information (owner):** the remaining risk is accepted: no tip depended on hidden cards in the measurement, but it is not proven for every card; the test keeps checking.
- **Who (owner):** every player for themselves, no room option.
- **Opponent (owner):** sees a short notice that a tip was taken, not which one; once per prompt, however often the player asks.
- **Protocol:** version 21 (both sides + fixtures): action `askTip`, messages `tip` (only to the player who asked) and `tipTaken` (the others), flag `tip` in `buttons`.
- **Client state:** whether a tip can be asked for is `canTip`, not part of `buttons`. Forge sends no new buttons after "OK" until it asks again, so the flag ends with the player's answer; a changed `buttons` object would make auto-pass act twice.

## Work packages
- [x] Feasibility: `AiTips` + `AiTipsTest` (real game: state, prompt, random numbers unchanged; duration; time limit `FT_`)
- [x] Owner's decisions: hidden information, who may use tips, visible to the opponent?
- [x] Protocol: both sides, fixtures, contract test, `HiddenInfoTest`
- [x] Web: button, highlight, texts in `i18n/de.json` and `en.json`, tests
- [x] Docs: `CHANGELOG.md`, `docs/playing.md`, `docs/hosting.md`, backlog

## Status log
- 2026-12-19: Phase created.
- 2026-12-19: Feasibility shown: `AiTipsTest` green (18 tips per test in real games against the AI; zones, tapped cards, mana, life, stack, prompt, random numbers, undo and every field `GameMemento` records unchanged, the game goes on).
- 2026-12-19: Hidden information measured: opponent's hand and library exchanged at random, and separately the own library reordered, 4 times each at 275 prompts (10 decks against Jeskai), with the same random numbers: no tip changed. In the AI's code the places found on this path use the size of the opponent's hand, not the cards. Not proven for every card Forge knows; `AiTipsTest.aTipDoesNotDependOnHiddenCards` keeps checking it.
- 2026-12-19: Protocol 21, gateway, web client and docs done. Gateway: all 36 test classes run, all green except `BestOfThreeTest` (see open items), `spotless:check` green; web 257 and protocol 6 tests, typecheck, lint and format green; Playwright smoke test green. In the browser with two players (9 tips): card highlighted and text only for the player who asked, notice for the other, tip gone after playing the card. The browser check found the *Tip* button still active after passing (now `canTip`).

## Open items
- `BestOfThreeTest.matchOfThreeWithSideboardingAndStandings` fails now and then, not because of this phase: 2 of 20 runs both with these changes and on `eb94724` without them (`ConcurrentModificationException` in Forge's `DeltaSyncManager` when a game ends; backlog, *Best of three can get stuck*).
- README screenshots: those showing the table (`combat.jpg`, `stack-and-preview.jpg`, `text-cards.jpg`) lack the *Tip* button. To be renewed with the backlog item *Generate the README screenshots*, planned after this phase.
- In the first main phase the AI often keeps creatures back for the second one, so "pass" there can mean "later". The text says so, but a player without a stop in the second main phase never gets there.
