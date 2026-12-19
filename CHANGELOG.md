# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **My decks:** save your own decks in the browser, then pick them on the start page for yourself or the AI. New, import from a text list or a sample deck, duplicate, delete, copy as text.
- **Deck editor:** search Forge's card database by name, type or rules text, filter by colour and by format, add cards to the main deck or the sideboard, or edit the text list directly. Forge checks the deck for the chosen format (Standard, Pioneer, Modern, Legacy, Vintage, Pauper, …) while you edit.
- Setting `FT_CARD_SEARCH_LIMIT` (default 60): most cards one card search returns.
- Protocol version 16: `searchCards`/`cardSearch`, `getDeckFormats`/`deckFormats`, `checkDeck`/`deckCheck`.

### Changed
- README shortened to features, screenshots and quick start; how to play, hosting and settings, and development are now in `docs/`.

## [0.1.0] - 2026-12-19

First release: play card games with your friends in the browser, using the Forge rules engine.

### Play
- Play against a friend (room with an invite code) or against the Forge AI
- Reconnect after a lost connection or a page reload
- Booster draft and sealed with friends and AI players, including deck building
- Best-of-three matches with sideboarding, and standings for draft and sealed
- 26 Standard sample decks, or paste your own list

### At the table
- Play cards by click or drag and drop; playable cards and legal targets are highlighted
- Arrows for targets, attackers and blockers
- Automatic mana payment, auto-pass and phase stops for fewer clicks
- Card images from Scryfall with a large preview, or text cards
- Backgrounds in your deck's colours
- English and German

### Hosting
- `scripts/host.sh` lets friends join through a Cloudflare tunnel, without a server of your own
- Opponents' hidden cards never reach your browser
