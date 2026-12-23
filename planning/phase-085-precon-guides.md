# Phase 085 – Guides for the new preconstructed decks

## Scope
The 205 decks from phase 084 show nothing but their name; the owner wants to know how to play them, as with the Commander decks (phase 044).

- **Guides:** plan, key cards and tips in English and German for each of the 205 decks.
- **Display:** in the dialog *Precon decks…*, below the picked deck.

Out of scope: Forge's 505 other preconstructed decks. The owner wants them next, in packages (backlog).

## Decisions
- **Style and length (owner, 2026-12-23):** as in phase 044. The English text has about 560 to 840 characters, the German one at most 905.
- **Key:** `<name> [<set>]`, as different decks share a name (*Draconic Fury* in GN2 and GN3). Forge's Commander decks keep the name alone, so reprints share a guide.
- **One file per language** as before; it loads only when a deck is picked.
- **Source of the texts:** written from the deck lists and Forge's card texts, not from memory. German keywords and creature types come from `vendor/forge/forge-gui/res/languages/cardnames-de-DE.txt` (name, German name, type, text); guessing them went wrong several times.
- **Checked by test:** every deck in `precons.json` has a guide in both languages, and each marked card is in that deck.
- **No scenario:** nothing changes at the table.
- **Protocol:** unchanged.

## Work packages
- [x] 205 guides in `i18n/preconGuides/en.json` and `de.json`
- [x] `guideKey` by set, `PreconGuide` for decks without a commander, tests
- [x] `CHANGELOG.md`, docs, backlog
- [x] Looked at in the browser
- [x] README screenshots checked

## Status log
- 2026-12-23: Phase created and built; `scripts/check.sh`, all 387 gateway tests and CI green, screenshots current (no picture shows the dialog).

## Open items
- None.
