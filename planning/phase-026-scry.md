# Phase 026 – Scry

## Scope
When a player scries, Forge passes the whole library to the GUI. The client showed one dialog entry per library card (53 instead of 1 with *Opt*), and the ids of the unseen cards gave away the order of the library.

- **Gateway:** asks only about the cards the player looks at and builds the list Forge expects from the answer.
- **Web:** a dialog with the two places, top and bottom of the library.

Out of scope: surveil and "put the rest on the bottom"; Forge asks those with other questions.

## Decisions
- **Protocol:** version 26 (25 until the merge with main, which had taken it): request `arrange` (`cards`, `toTop`, `toBottom`) and reply `arrangement` (`top`, `bottom` = indices into `cards`). The cards come with their details, as in `shownCards`, because library cards are not in the state.
- **Who sees them:** Forge's third argument (`manipulable`), and of those only what `mayView` allows. Neither the rest of the library nor its size is in the request.
- **Order:** `PlayerControllerHuman.arrangeForMove` reads the movable cards at the start of the list as "top" and those at its end as "bottom". So the answer becomes: top cards, untouched library, bottom cards. The first top card is drawn next, the last bottom card is the very last of the library.
- **No answer** (timeout, concede, room closed): the library stays as it is. `null` would crash Forge.
- **Other callers:** none in Forge 2.0.16. `manipulateCardList` is only called by `arrangeForMove`, and that only by `arrangeForScry` (top and bottom allowed, never `toAnywhere`). Should a later version pass `toAnywhere`, the dialog offers top and bottom, which is allowed then, too.

## Work packages
- [x] Gateway: `RequestMapper.arrange`; `ArrangeTest` (list for Forge, refused answers)
- [x] `ScryTest`: *Opt* to the top and to the bottom, *Preordain* one each way and both in another order; checks the next draw and Forge's library. Also: refused answer, no answer
- [x] `HiddenInfoTest`: only the looked-at cards, nothing at all for the opponent
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: `ArrangeDialog.tsx`, texts in `i18n/de.json` and `en.json`
- [x] Looked at in the browser (`browser-check`)
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [x] README screenshots checked (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created and implemented.
- 2026-12-19: In the browser against the AI: *Opt* asks about one card, *Preordain* about two; one card to the bottom, then the spell resolves.
- 2026-12-19: `check.sh full` (146 Java, 269 web, 6 protocol tests) and the Playwright smoke test green.
- 2026-12-19: README screenshots current: none of them shows a scry or the changed start page.
- 2026-12-19: Merged main (phases 023 to 025); renumbered from phase 023 to 026, protocol 25 to 26. All Java (151), web (283) and protocol (6) tests green.

## Open items
- None.
