# Phase 044 – Deck guides and notes

## Scope
The sample decks have guides on how to play them; Forge's Commander decks (184, only one with a description) and the
player's own decks have nothing.

- **Notes:** a free text per saved deck, edited in the deck editor, shown in *My decks* and on the start page.
- **Commander guides:** plan, key cards and tips in English and German for Forge's Commander decks, in batches of about 20.

Out of scope: guides for Forge's 505 other preconstructed decks (they have Forge's own short description).

## Decisions
- **Where the texts live:** `apps/web/src/i18n/preconGuides/{en,de}.json`, loaded when a Commander deck is picked in the dialog, so the start page does not grow. Forge stays unmodified.
- **Key:** the deck's name (the `Name=` line, not the file name: those lack colons) without `[SET] [YEAR]`. Reprints have the same cards and share a guide; check this with a `diff` of the two `.dck` files before writing one.
- **Which decks:** every precon with a commander (`Precon.commander`), not `source`: 60 Commander decks are also in Forge's `quest/precons`, 58 of them card for card the same. Without a twin of the same name: *Reap the Tide* (the other one is *Reap the Tides*); *Upgrades Unleashed* differs by one card (no *Nissa, Voice of Zendikar*), so do not name her in the guide.
- **Written for any number of players** (owner, 2026-12-20): Commander with more than two players is planned (backlog), and Forge supports up to 8. Write "an opponent", "each opponent"; where a deck plays differently with two players (goad), add one sentence about it.
- **Sources:** deck list (`res/quest/commanderprecons/<name>.dck`) and the `Oracle:` line of the key cards' scripts (single files only), not memory. A script checks that every card named is in the deck.
- **Notes:** optional field `notes` of the saved deck in the browser's storage, so older decks still load. Not part of the deck text: *Copy as text* leaves them out, *Duplicate* keeps them.
- **Protocol:** unchanged.

## Work packages
- [x] Web: notes (editor, *My decks*, start page) + tests
- [x] Web: guide in the dialog of Forge's decks + tests
- [x] Guides, batch 1: *Abzan Armor* to *Built from Scratch* (18 guides, 20 decks)
- [x] Owner reviews style and quality of the guides (samples from batch 3)
- [x] Guides, batch 2: *Cabaretti Cacophony* to *Draconic Destruction* (21 guides, 22 decks)
- [x] Guides, batch 3: *Draconic Dissent* to *Fae Dominion* (20 guides, 21 decks)
- [x] Guides, batch 4: *Family Matters* to *Heavenly Inferno* (18 guides, 20 decks)
- [x] Guides, batch 5: *Invent Superiority* to *Mirror Mastery* (20 guides, 20 decks)
- [x] Guides, batch 6: *Mishra's Burnished Banner* to *Plunder the Graves* (20 guides, 21 decks)
- [x] Guides, batch 7: *Political Puppets* to *Scrappy Survivors* (20 guides, 20 decks)
- [x] Guides, batch 8: *Seize Control* to *Tinker Time* (20 guides, 20 decks)
- [x] Guides, batch 9: *Token Triumph* to *Wretched Ranks* (19 guides, 20 decks)
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] Full check, Playwright smoke test
- [x] README screenshots checked: none shows the deck dialogs, the deck editor or *My decks*, so this phase makes none outdated

## Status log
- 2026-12-20: Phase created; notes, guide display and batch 1 written. Full check green (385 web, 6 protocol, 230 Java tests), smoke test green; notes and guides looked at in the browser.
- 2026-12-20: Owner: guides must not assume two players; batch 1 reworded. Batch 2 written.
- 2026-12-20: CI for batch 2 green. Batch 3 written; script check of card names and deck names clean.
- 2026-12-20: Owner approved style and length (about 700 to 820 characters in English, up to 900 in German; English card names in the German text stay). Batch 4 written. Explaining technical terms in the guides: in the backlog.
- 2026-12-20: CI for batch 4 green. Batch 5 written; script check of card names, deck names and lengths clean.
- 2026-12-20: CI for batch 5 green. Batch 6 written; script check of card names, deck names and lengths clean.
- 2026-12-20: CI for batch 6 green. Batch 7 written; script check of card names, deck names and lengths clean.
- 2026-12-20: CI for batch 7 green. Batch 8 written; script check of card names, deck names and lengths clean.
- 2026-12-20: CI for batch 8 green. Batch 9 written: all 184 decks have a guide (176 guides; reprints share one). Script check of card names, deck names and lengths clean. `check.sh full` green (386 web, 6 protocol, 230 Java tests). README screenshots current. Phase done.
- 2026-12-20: Renumbered from 043 to 044, as `main` already had a phase 043 (Oathbreaker and Tiny Leaders); commits up to batch 9 say 043. `main` merged into the branch.

## Open items
- Guides for Forge's other preconstructed decks: in the backlog.
