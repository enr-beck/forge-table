# Phase 079 – Card suggestions for a commander

## Scope
Building a Commander deck starts with the question which cards fit the commander. Forge ships data on that (made for its own generated decks), the client did not use it.

- **Gateway:** Forge's data on which cards are played with a commander, as an order and a filter for the card search.
- **Deck editor:** a button *Suggestions for the commander* in the search row, for decks with a commander.

Out of scope: suggestions for decks without a commander, data from other sites (EDHREC), completing a whole deck.

## Decisions
- **Source:** `res/deckgendecks/Commander.dat` and `Oathbreaker.dat`, read with Forge's `CardThemedMatrixIO.loadMatrix`. Tiny Leaders, Brawl and PreDH use Commander's data (as Forge does for Tiny Leaders); the format filter removes what they do not allow. Not `CardRelationMatrixGenerator.initialize`: if a file cannot be read, it writes a new one into `res/`.
- **Read at the first question**, not at the start (phase 062 took it out there): about 2 to 4 s once per gateway, about 20 MB.
- **Part of the search, no list of its own:** the search text and the filter buttons narrow the suggestions, pages work as before.
- **Opened by the button** (owner, 2026-12-23), over on at once for decks with a commander or a tab of their own: a normal search always finds all cards.
- **Left out:** basic lands (they would lead every list) and the cards already in the deck. A suggestion added meanwhile stays in its place, marked *In the deck*, so the cards do not move under the mouse.
- **Colour identity:** Forge's `isLegalCardForCommanderPredicate`; needed for partners, whose data holds cards of all their partners' colours.
- **No numbers shown:** what Forge's counts are measured against is not documented, so only their order is used.
- **Commander without data:** the cards played with the known commanders of exactly the same colours, and the editor says so.
- **Protocol 75:** `suggestFor` in `searchCards`, `suggested` in `cardSearch`.
- **No table scenario:** nothing changes at the table. To try it by hand: *Manage decks → Edit* a deck with a commander, press *Suggestions for the commander*.

## Work packages
- [x] Look at the data: is it good enough?
- [x] Gateway: `CommanderSuggestions`, `CardSearch` + `CommanderSuggestionsTest`
- [x] Protocol, fixtures, contract test
- [x] Web: button, note, mark on added cards, texts + `DeckEditor.test.tsx`
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] Owner's choice: how the suggestions open
- [x] CI green

## Status log
- 2026-12-23: Phase created from the backlog. Forge's data looked at (2.0.16): good for the commanders it has (Krenko: Goblin Warchief, Skirk Prospector, Impact Tremors), about 270 cards each. It has 1023 of the 3973 cards Forge accepts as a commander: 31 of 920 from 2026, 121 of 470 from 2025. Oathbreaker is thin: 109 of 340, often counted from one or two decks.
- 2026-12-23: Built; looked at in the browser (1440×900 and phone, German). README screenshots current: none shows the deck editor.
- 2026-12-23: CI green on the branch (run 51343172846, all gateway game tests). Main merged, protocol 75 instead of 71.

## Open items
- `searchCards.colors` is still unused by the client (phase 077).
