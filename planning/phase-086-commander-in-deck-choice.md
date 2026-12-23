# Phase 086 – The commander when choosing a deck

## Scope
A Commander deck in the deck choice showed only its name and colours; the owner could not tell who the commander is and what it does (2026-12-23).

- **Name:** every Commander deck in the precon dialog, in *My decks*, in the deck list and below the chosen deck (start page, AI's deck, room) names its commander; pointing at the name shows the card. In the open deck list it is plain text.
- **Card:** the picked precon shows its commander's card beside the guide.
- **Search:** the precon dialog finds decks by commander, by the English and the German name.

## Decisions
- **Card only for the picked deck** (proposal; the owner decides, see open items): a picture in every row would load up to 100 images from Scryfall when a year opens, and fewer decks would fit on the screen.
- **Source:** precons get the names from the gateway, from the deck's Commander section. Own decks are read from their text list, as before.
- **Protocol:** version 80, `commanders` per deck in `precons`. No hidden information: it is a public deck list.
- **No scenario:** nothing changes at the table.

## Work packages
- [x] Protocol and gateway, tests
- [x] Web: `Commanders.tsx` and the places above, tests
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] Looked at in the browser
- [ ] README screenshots checked (after the decision)

## Status log
- 2026-12-23: Phase created and built with the proposal; `scripts/check.sh` green, drafts shown to the owner.

## Open items
- Owner decides (drafts in the project files, `commander-in-deck-choice/`): precon dialog with the card for the picked deck only, a small artwork in every row, or tiles with the card; chosen deck on the start page with the name only or with the card.
