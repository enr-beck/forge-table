# Phase 086 – The commander when choosing a deck

## Scope
A Commander deck in the deck choice showed only its name and colours; the owner could not tell who the commander is and what it does (2026-12-23).

- **Name:** every Commander deck in the precon dialog, in *My decks*, in the deck list and below the chosen deck (start page, AI's deck, room) names its commander; pointing at the name shows the card. In the open deck list it is plain text.
- **Card:** each row of the precon dialog shows the commander's artwork, the picked one its card beside the guide.
- **Search:** the precon dialog finds decks by commander, by the English and the German name.

## Decisions
- **Precon dialog (owner, 2026-12-23):** a small artwork at the right of every closed row; the picked row shows the whole card instead. Turned down: no picture in the rows, tiles with the card.
- **Start page (owner, 2026-12-23):** the chosen deck shows the name only, the card on hover.
- **Loading the artworks:** the cards of all rows drawn are asked for in one message; the browser loads an image only when its row comes near the visible part (`loading="lazy"`), so opening a year does not fetch everything from Scryfall at once.
- **Source:** precons get the names from the gateway, from the deck's Commander section. Own decks are read from their text list, as before.
- **Protocol:** version 80, `commanders` per deck in `precons`. No hidden information: it is a public deck list.
- **No scenario:** nothing changes at the table.

## Work packages
- [x] Protocol and gateway, tests
- [x] Web: `Commanders.tsx` and the places above, tests
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] Looked at in the browser
- [x] README screenshots checked

## Status log
- 2026-12-23: Phase created and built with the proposal; `scripts/check.sh` green, drafts shown to the owner.
- 2026-12-23: Artworks in the rows built after the owner's choice. Screenshots current (`start.webp` shows Constructed, no picture shows the dialog).

## Open items
- Owner: look at the rows with real card images (Scryfall is blocked in the cloud, checked there with placeholder pictures).
