# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Replay a draft in the browser: open a downloaded pick log under **Replay a draft** and step through it pick by pick, with every seat's pack, picks and pool (phase 015).
- Setting `FT_MAX_DRAFT_REPLAYS` (default 2): most draft replays running at the same time.
- Protocol version 19: `replayDraft` and `draftReplay`.
- Play vs AI: the AI can play a random sample deck, a new one every game
- Backgrounds can show mana symbols instead of landscapes, large or as a pattern (*Backgrounds* in the settings)
- Combat damage: the dialog shows the lethal damage for each creature and starts with Forge's automatic split
- Auto-yield: *Always pass* on an ability on the stack lets Forge pass for it from then on; the list below the stack takes it back
- *Pass until the stack is empty* below the stack; it stops if an opponent casts a spell or attacks you
- Drag and drop: a copy of the card follows the mouse pointer

### Changed
- Protocol version 18
- Sample decks are listed without "Standard" in the name; the simple Red Aggro and Green Stompy decks are no longer offered, the start page begins with Mono Red, and the default AI deck is Mono Green (`FT_AI_DECK`)
- A deck with several colours gets one landscape made of a part per colour, instead of one landscape per colour side by side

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
