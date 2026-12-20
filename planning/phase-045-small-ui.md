# Phase 045 – Favourite decks, dragging the card itself, card backs

## Scope
Three small client-only items from the backlog: decks can be marked as favourites, a dragged card leaves its place instead of showing a copy, and the back of hidden cards can be chosen.

- **Favourite decks:** star in the deck manager and the sample/precon browsers; favourites first there and in the deck selection on the start screen; "random favourite" as a source of the AI's deck.
- **Drag the card itself:** the original leaves its place while it is dragged and the card follows the pointer.
- **Card backs:** six designs of our own, picker with previews in the settings; each player's choice is shown to everybody at the table, like sleeves.

Out of scope: colour variants of the designs; more designs (proposed: pixel art, stained glass, paper cut, art deco, Celtic knot).

## Decisions
- **Favourites storage:** a list of deck keys under its own storage key (`forge-table.favourites`), so marking does not change `updatedAt` and sample decks and precons can be marked too.
- **Random favourite for the AI (owner, 2026-12-20):** yes, drawn from all marked decks; the deck stays a surprise like the random sample deck.
- **Favourites in the start page's deck lists:** a group of their own above *My decks* and *Sample decks*.
- **Drag – gap in the hand (owner, 2026-12-20):** stays; the card is hidden with `visibility` (the browser's drag hangs on its element), one tick after the drag starts, because hiding it at once can cancel the drag.
- **Drag – position under the pointer (owner):** where the card was grabbed (share of width and height, so a zoomed hand card and the ghost line up), half transparent (opacity 0.65) so the target stays visible.
- **Drag – blockers too (owner):** yes, same behaviour.
- **Card backs – who sees them (owner):** everybody, like sleeves: each player chooses, the gateway stores it per seat and sends it in `room`; hidden cards show their owner's design (`CardState.ownerId`, the zone's player for hand and library backs).
- **Card back designs (owner):** classic (the old back), woodblock, star chart, manuscript, five colours, single colour; drawn in CSS like the old back, colours in `theme.css`, never the original card back.
- **Card back ids:** the gateway checks only their shape (`[a-z0-9-]{1,32}`), not a list: new designs need no gateway change; the client draws an unknown id as *classic*. The AI chooses none.
- **Protocol:** version 37: `setCardBack` (client), `cardBack` in `SeatState`. No card information, so `HiddenInfoTest` is unaffected.

## Work packages
- [x] Web: favourites (store, deck manager, browsers, start screen, AI source), texts in `i18n/de.json` and `en.json`
- [x] Web: drag the card itself (`DragGhost`, `Card`, `PlayerArea`, `GameTable`)
- [x] Gateway + protocol: `setCardBack`, `SeatState.cardBack` (`RoomRegistryTest`)
- [x] Web: card backs (designs in CSS, colours via `theme.css`, picker in the settings, sent once seated)
- [x] Playwright smoke test still green (CI)
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: current (card backs default to the old design, the other changes are not in the pictures)

## Status log
- 2026-12-20: Phase created.
- 2026-12-20: Favourites, dragging and card backs built; checked in the browser (two players with different backs, a drag mid-way, the sample deck list with stars). `check.sh full` green.

## Open items
- Colour variants and more card back designs, if the owner wants them.
