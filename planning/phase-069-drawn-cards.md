# Phase 069 – Drawn cards fly into the hand, sorting the hand between cards

## Scope
- A card you draw flies from the library to the middle (or an edge) of the screen, is shown large for a moment and flies
  on into the hand (owner, 2026-12-22).
- A hand card can be dropped between two others, not only on another card (owner, same day).
- Larger piles for graveyard, library, exile and command zone (owner, same day).

Web only, no protocol change.

## Decisions
- **Place (owner):** setting *Drawn cards*: middle (default), right edge, no animation; plus a slider for the time
  (`Timings.drawn`, 1 s).
- **Opponents (owner):** small card backs from their library to their hand, no stop.
- **What counts as drawn:** two states are compared (`game/drawnCards.ts`): new in your hand, visible nowhere before, and
  your library got smaller. So searching the library for a card flies too; milling and returned cards do not. Not
  the server message `gameEvents` (draw): it has no card ids and does not arrive with the state. For opponents only the
  library and hand sizes everybody sees.
- **Nothing waits:** the hand card is there at once, invisible (`card--arriving`) but clickable; the flying card lets clicks
  through. Cards drawn during a flight follow as one group, so draws never add up to a long wait.
- **No flight** for the opening hand (the mulligan shows it large), for a spectator's lower seat only face down, and
  none at all with *Animations: reduced*.
- **Always the whole card** while large, as in the preview, also with "Cards show: only the artwork" (Scryfall's rules).
- **Drop in the hand:** the hand itself is the drop zone (`game/handDrop.ts`). Its cards take no pointer events during a drag:
  when a card moved under the resting pointer, Chromium dropped nothing.
- **Pile size:** 3.6rem wide instead of 2.5 (`--pile-w`); 4.8rem was tried and shrinks the battlefield cards on a full
  table (1920 px: 156 to 134 px) or touches them (1440 px). Small opponents (phase 050) keep 2.5rem. The owner was asked
  to choose the size.

## Work packages
- [x] `DrawnCards`, `useDrawnCards`, `OpponentDraws`, `flight.ts`; `CardPicture` shared with `DragGhost`
- [x] Settings (page *Cards*), reset/export/import, texts
- [x] `Hand`: gap while dragging, drop between cards
- [x] Tests: `drawnCards`, `handDrop`, `DrawnCards`, `GameTable`, `SettingsDialog`
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-draw`
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] Larger piles
- [ ] README screenshots: the table images show the old, smaller piles (see open items)

## Status log
- 2026-12-22: Built on `claude/drawn-card-flight`; both places, the opponent's draw and six drops in the hand looked at in
  the browser (text cards only, Scryfall is blocked in the cloud).

## Open items
- Owner: look at it with real card images.
- Renew the table images in `docs/images/` on the owner's machine (`browser-check --images`, Scryfall is blocked in the
  cloud): the piles are larger.
