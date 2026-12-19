# Phase 022 – Choose cards from the library

## Scope
When *Sleight of Hand* resolves, Forge lets the player choose from the top two cards of the library. The client showed none of them and both buttons were off, so the player was stuck. The same happened with every search of the library.

- **Gateway:** sends the cards Forge offers for such a choice, with their details, to the player who chooses.
- **Web:** shows them in the middle of the table; a click sends `selectCard`.

Out of scope: ordering cards (scry, rest on the bottom); Forge asks that in a dialog.

## Decisions
- **Protocol:** still version 22 (not pushed yet, additive): `shownCards` in `selection` = the cards of `cardIds` that are not in the state. Not part of the state, because Forge shows them only for the time of the choice; the next selection takes them away.
- **Who sees them:** only Forge's `mayView` decides. Forge allows the player who chooses to look at the cards just before it asks (`tempShowCards`) and takes that back afterwards. Only cards Forge offers are sent, never the rest of the library.
- **Any zone:** the rule is "not in the state", not "in the library", so cards from the sideboard work the same way. For those `findClickableCard` also accepts the cards of the current selection; library cards were accepted already.
- **No dialog:** the cards lie above the table, Forge's text and buttons stay in the prompt box, as for every other choice. Chosen cards get the pink frame, but no arrow.

## Work packages
- [x] Protocol: both sides, fixture, contract test
- [x] Gateway: `ViewProjector.selection`; `LibraryChoiceTest` plays *Sleight of Hand* (one of two), *Stock Up* (two of five) and *Lay of the Land* (search) to the end
- [x] `HiddenInfoTest`: the opponent gets neither the cards nor their ids, the player only the offered ones and only during the choice
- [x] Web: `ShownCards.tsx`, texts in `i18n/de.json` and `en.json`
- [x] Looked at in the browser (`browser-check`)
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [x] README screenshots checked (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created and implemented. In the browser against the AI: the chosen card of *Sleight of Hand* arrives in the hand; a search with 36 offered cards scrolls; the first of two chosen cards stays marked.
- 2026-12-19: README screenshots current: none of them shows a choice from the library.
- 2026-12-19: `check.sh full` (132 Java, 264 web, 6 protocol tests) and the Playwright smoke test green.

## Open items
- Scry lists the whole library, ids of unseen cards included: in the backlog (*Scry lists the whole library*).
- Not checked: playing a card from the top of the library (an effect that allows it). `actionableIds` still leaves library cards out.
