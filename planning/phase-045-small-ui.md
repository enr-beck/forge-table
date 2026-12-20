# Phase 045 – Favourite decks, dragging the card itself, card backs

## Scope
Three small client-only items from the backlog: decks can be marked as favourites, a dragged card leaves its place instead of showing a copy, and the back of hidden cards can be chosen.

- **Favourite decks:** star in the deck manager and the sample/precon browsers; favourites first there and in the deck selection on the start screen; "random favourite" as a source of the AI's deck.
- **Drag the card itself:** the original leaves its place while it is dragged and the card follows the pointer.
- **Card backs:** a few designs of our own, picker with previews in the settings.

Out of scope: card backs visible to the opponent (sleeves).

## Decisions
- **Favourites storage:** a list of deck keys under its own storage key (`forge-table.favourites`), so marking does not change `updatedAt` and sample decks and precons can be marked too.
- **Random favourite for the AI (owner, 2026-12-20):** yes, drawn from all marked decks; the deck stays a surprise like the random sample deck.
- **Drag – gap in the hand:** pending owner.
- **Drag – position under the pointer:** pending owner.
- **Drag – blockers too:** pending owner.
- **Card backs – who sees them:** pending owner.
- **Protocol:** unchanged.

## Work packages
- [ ] Web: favourites (store, deck manager, browsers, start screen, AI source), texts in `i18n/de.json` and `en.json`
- [ ] Web: drag the card itself (`DragGhost`, `Card`, `Hand`)
- [ ] Web: card backs (designs in CSS, colours via `theme.css`, picker in the settings)
- [ ] Playwright smoke test still green
- [ ] `CHANGELOG.md`, `docs/playing.md`
- [ ] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-20: Phase created.

## Open items
- None yet.
