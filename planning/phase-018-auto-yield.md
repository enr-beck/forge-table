# Phase 018 – Auto-yield per card

## Scope
Triggers that come up every turn ask for priority every time. Forge can pass for a chosen ability by itself; until now the client did not offer it.

- **Web:** *Always pass* on an ability on the stack; the chosen ones are listed below the stack, *Ask again* takes one back.
- **Gateway:** passes the choice on to Forge (`YieldUpdate.CardAutoYield`) and reports it in the state.

Out of scope: "pass until the stack is empty" (backlog), answering "you may" triggers always with yes or no (Forge's `TriggerDecision`).

## Decisions
- **Per card, not per ability text:** the choice covers one ability of one card on the table; a second copy asks on its own. That is Forge's full key. Its other mode (same text on every card) would need a second button.
- **Only for abilities:** as in Forge's desktop menu (`StackItemView.isAbility`); spells have `autoYield: null`.
- **Until the game ends:** Forge forgets the choices then (`clearAutoYields`), so every game of a match starts without.
- **Forge's key stays in the gateway** (`AutoYields`): it contains the card's real name. The browser gets a number and the text it has seen on the stack.
- **`sendYieldUpdate`, not `setShouldAutoYield`:** for remote players Forge reads the choice from another place than `setShouldAutoYield` writes it to.
- **Protocol:** version 17: `stack[].autoYield`, `state.autoYields`, actions `startAutoYield` and `stopAutoYield`. The open branches of phases 015 and 016 also use 17; whoever merges later takes the next number.

## Work packages
- [x] Protocol: both sides, fixtures, contract test
- [x] Gateway: `AutoYields`, `Seat` + test (`AutoYieldTest`, a real game)
- [x] Web: stack view, texts, tests
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [ ] Playwright smoke test (CI, after the push)

## Status log
- 2026-12-19: Phase created and built. Full gateway suite and web tests green; stack view checked in a browser with fixture messages. The suite showed `ConnectionLimitsTest` to be flaky under load (messages sent after the close reset the connection): fixed, 180 repetitions green.

## Open items
- None.
