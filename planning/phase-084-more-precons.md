# Phase 084 – More preconstructed decks, in groups

## Scope
Forge ships 689 preconstructed decks; the owner asked for the ones on EDHREC's list too, and for groups in the long lists.

- **More decks:** the products Forge lacks, with at least 60 cards.
- **Groups:** preconstructed decks by kind of product, sample decks by play style.
- **Set symbols:** beside the set's name in the list of preconstructed decks.

Out of scope: loading decks live from a website, guides for the new decks, set symbols in the draft lobby and on text cards.

## Findings (2026-12-23)
- Of 206 Commander products (2011 to November 2026) Forge 2.0.16 lacks two, both from Secret Lair. The gap is in two-player decks.
- EDHREC has no documented interface. `taw/magic-search-engine` (MIT) has every product as one JSON file and is reachable from the cloud workspace.

## Decisions
- **Which decks (owner, 2026-12-23):** the missing Commander decks and the decks for two players. Left out: Arena, Magic Online, Shandalar and welcome decks, half decks and packs to combine.
- **Import once:** `scripts/import-precons.mjs` writes `apps/gateway/src/main/resources/precons.json`; nothing is loaded at run time. Two lists with 90 % equal cards count as the same deck. Colours, formats and card names still come from Forge.
- **Forge's own decks:** Forge does not say the kind, and for 68 quest decks no set or year either, so the script compares them with the source and writes that into the same file. For its Commander decks set and year come from the name ("Elven Empire [KHC] [2021]"). Four Commander decks without a commander in Forge's quest folder are "other".
- **Duplicates:** 59 Commander decks are in both of Forge's folders; only the one from the commander folder is listed. A favourite on the other one is lost.
- **Groups (Claude's choice, told to the owner):** closed at first, all open while searching; the newest first; favourites on top. In Commander, where all decks are of one kind, by year.
- **Play styles:** our own table `sampleStyles.ts`, after the guides; not in the deck files, so stored deck texts stay valid.
- **Name:** "Forge's decks" became "Preconstructed decks", as not all come from Forge now.
- **Set symbols (owner, 2026-12-23):** Keyrune, as an exception in `CLAUDE.md` section 10. Font and table of characters load when the list opens; a set without a symbol shows none.
- **Protocol:** version 78 (76 and 77 are taken by open branches): `kind` per deck in `precons`, source `extra`.

## Work packages
- [x] Script and list, `ExtraPrecons`, `PreconDecks`; `PreconDecksTest`
- [x] Protocol 78, fixtures, contract test
- [x] Web: `DeckGroup`, `deckGroups.ts`, `sampleStyles.ts`, `setSymbols.ts`, tests
- [x] `CHANGELOG.md`, docs, README notice, `CLAUDE.md`
- [x] Looked at in the browser
- [x] README screenshots checked: `start.webp` renewed, the others current

## Status log
- 2026-12-23: Phase created and built; `scripts/check.sh` green, the game tests run in CI.

## Open items
- Renumber the protocol if main moves on before the merge.
