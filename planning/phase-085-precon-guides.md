# Phase 085 – Guides for the preconstructed decks

## Scope
The 205 decks from phase 084 show nothing but their name, Forge's own decks without a commander only a short English description; the owner wants to know how to play them, as with the Commander decks (phase 044).

- **Guides:** plan, key cards and tips in English and German for each of the 205 decks, then for Forge's decks without a commander (441 written).
- **Display:** in the dialog *Precon decks…*, below the picked deck.

Forge's decks came second, in packages by kind: challenger and event decks, planeswalker and starter decks, intro decks, theme decks (owner, 2026-12-23).

## Decisions
- **Style and length (owner, 2026-12-23):** as in phase 044. The English text has about 560 to 875 characters, the German one at most 915.
- **Key:** `<name> [<set>]` for the decks Forge does not ship, as different decks share a name (*Draconic Fury* in GN2 and GN3). Forge's decks keep the name alone, so reprints share a guide; the exception is `Grave Danger [TOR]`, as a Commander deck has that name too. `findGuide` looks for the name with the set first, then for the name.
- ***Reap the Tide* listed twice:** Forge spells this Commander deck differently in its two folders, so the check by name let the second entry through, without a guide. `PreconDecks` now compares the cards too.
- **One file per language** as before; it loads only when a deck is picked.
- **Source of the texts:** written from the deck lists and Forge's card texts, not from memory. German keywords and creature types come from `vendor/forge/forge-gui/res/languages/cardnames-de-DE.txt` (name, German name, type, text); guessing them went wrong several times.
- **Checked by test:** every deck in `precons.json` has a guide in both languages, Forge's included. For the 205 decks the test also checks that each marked card is in the deck; for Forge's decks that was checked once while writing, as the web tests run in CI without the submodule.
- **No scenario:** nothing changes at the table.
- **Protocol:** unchanged.

## Work packages
- [x] 205 guides in `i18n/preconGuides/en.json` and `de.json`
- [x] `guideKey` by set, `PreconGuide` for decks without a commander, tests
- [x] `CHANGELOG.md`, docs, backlog
- [x] Looked at in the browser
- [x] README screenshots checked
- [x] Guides for Forge's decks: challenger and event (27), planeswalker and starter (72), intro (148), theme (194)
- [x] `findGuide`, tests, *Reap the Tide*, docs

## Status log
- 2026-12-23: Phase created and built; `scripts/check.sh`, all 387 gateway tests and CI green, screenshots current (no picture shows the dialog).
- 2026-12-23: Guides for Forge's decks added, all decks in the list now have one; `findGuide` replaces `guideKey`; *Reap the Tide* no longer listed twice. Screenshots current (no picture shows the dialog).

## Open items
- None.
