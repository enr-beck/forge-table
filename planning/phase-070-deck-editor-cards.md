# Phase 070 – Deck editor with the deck as cards

## Scope
The deck editor showed the deck only as a list at the side. The owner wants to see the cards themselves, with the search above.

- **Upper half:** the first cards matching search text, colours and format; with a format chosen, already before typing.
- **Lower half:** the deck as cards in columns; *List* and *Text* stay as other views.
- **Fix:** the search was refused for Commander, Brawl, Oathbreaker and Tiny Leaders.

Out of scope: limiting the search to the commander's colour identity.

## Decisions
- **Columns by mana value** (owner, 2026-12-22, over rows by card type or a switch between both): almost the whole deck fits without scrolling.
- **Two switches, type and mana value** (owner, 2026-12-22, after the choice above): types are rows from top to bottom, mana values columns from left to right; default mana value only, kept in the browser (`forge-table.deckGrouping`). Lands stay a column of their own: the switches are for spells.
- **Click removes one copy**, as the counterpart of a click in the search; the other actions lie on the card under the mouse.
- **Mana value from Forge**, not counted from the cost in the client.
- **Search shortcuts** (owner, 2026-12-22, as in Magic Arena): Forge's `AdvancedSearchParser` reads each shortcut, `CardQuery` only links the words, because Forge's own `SFilterUtil` fails on unfinished input. Added: `m:` for the mana value (Arena), `kw:` (broken in Forge). Text without a shortcut stays one phrase as before. Set and rarity look at every printing and show the one that matches. No protocol change: `searchCards.query` stays a text.
- **Protocol:** version 63: `DraftCard.manaValue` (additive, public card data only).

## Work packages
- [x] Gateway: `CardSearch` with Forge's `DeckFormat` filter for the formats with a commander, `DraftCards.manaValue` + tests
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: `DeckColumns`, editor layout, texts, Vitest
- [x] No scenario: nothing changes at the table
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: none shows the deck editor
- [ ] Playwright smoke test still green (CI)

## Status log
- 2026-12-22: Phase created after two drafts; built. The two switches added on the owner's request. Checked in the browser (1440×900 with all four groupings, 1280×720 with a Commander deck); `scripts/check.sh` green (622 web tests). README screenshots current: none shows the deck editor.
- 2026-12-22: Merged main, renumbered from 069 (taken by the drawn cards); protocol 63 stays.
- 2026-12-22: Pull request 120 merged. Search shortcuts with help on branch `claude/deck-search-shortcuts`; `scripts/check.sh` and `DeckEditorTest` green, looked at in the browser.
- 2026-12-23: Search answers carry `total` (protocol 70, renumbered from 68 and 69 after merging main twice, branch `claude/search-result-count`): the pager shows the exact number of pages and the cards in view ("Page 2 of 4 · 21–40 of 75") instead of "Page 2 of 2+".
- 2026-12-23: Card size as a slider (owner: Small/Large not enough): factor 0.7–2 in `--deck-card-scale`, stored under the old key (`large` reads as 1.5). A page in view with room for more cards loads them (before only an empty page did, so smaller cards left the first page part empty), for the page size once it rests 400 ms: one request per slider drag. No scrollbar on the result pages.

## Open items
- Look at it with real card images on the owner's machine (Scryfall is blocked in the cloud).
