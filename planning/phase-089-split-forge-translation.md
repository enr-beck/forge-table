# Phase 089 – Split the translation between Forge and the protocol

## Scope
Package 4 of the code analysis of 2026-12-25: the three large classes in `forgetable.gateway.forge` get smaller, without changing what is sent.

- **ViewProjector** (1031 lines): what a player may know (`CardVisibility`), one card as `CardState` (`CardStates`), the options of a choice (`ChoiceOptions`) and finding a card by its id (`ViewFinder`) become classes of their own. A hidden card is made by `CardState.hidden(…)` instead of 30 arguments in a row.
- **JsonGuiRemote** (730): the questions about Forge's open input go to `OpenPrompt`.
- **RequestMapper** (585): one method per question of Forge; the kinds of question the protocol knows, with the checks of the replies, go to `Questions`.

Out of scope: the open questions, their timeouts and locks in `JsonGuiRemote` (they belong together, and moving them would only add risk).

## Decisions
- **Hidden information:** who may know which card is decided in `CardVisibility` only, still by asking Forge. The other new classes ask it.
- **Protocol:** unchanged.

## Work packages
- [x] `CardVisibility`, `CardStates`, `ChoiceOptions`, `ViewFinder`
- [x] `OpenPrompt`
- [x] `Questions`, one method per question
- [x] `check.sh --full`

## Status log
- 2026-12-27: Phase created and implemented. `ViewProjector` 1031 → 472 lines, `JsonGuiRemote` 730 → 592, `RequestMapper` 585 → 383; new: `CardVisibility`, `CardStates`, `ChoiceOptions`, `ViewFinder`, `OpenPrompt`, `Questions`, none above 340 lines. No change for players, so no changelog entry, scenario or protocol version. README screenshots: current as before, the web client is untouched.

## Open items
- None.
