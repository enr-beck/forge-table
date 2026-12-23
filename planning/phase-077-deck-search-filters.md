# Phase 077 – Filter buttons in the deck editor

## Scope
The card search knows many shortcuts (phase 070), but only for those who learn the syntax. The most common ones become buttons.

- **Filter bar** below the search field: colours, mana value, card type, rarity, common keywords, *Reset filters*; folds away.
- **Same text:** the buttons write Forge's shortcuts into the search field and show the ones found there.

Out of scope: buttons for rules text, power/toughness/loyalty and set (typed as before).

## Decisions
- **Layout** (owner, 2026-12-23, from three drafts): a bar below the search field, over drop-down menus in the search row or a column left of the results. The browser remembers whether it is open; at first only on windows where a whole row of results still fits below it (840 px high).
- **Several colours** (owner, 2026-12-23): *any of these* by default, as the colour buttons worked before; a switch offers *all*, *exactly* and *at most* (`c:ur`, `c=ur`, `c<=ur`; *any* is `(c:u or c:r)`).
- **Keyword menu** (owner, 2026-12-23): 16 common keywords; several must all match. Of several types, mana values or rarities one is enough.
- **The search text is the only state** (`apps/web/src/decks/searchFilters.ts`): buttons are read from it on every render. Read back is one term per row of buttons that applies to the whole search; anything else (`-c:r`, a second colour term, a top-level "or") stays text. The buttons' terms are written in front, so that typing goes on at the end.
- **Meaning of the typed text stays:** text without a shortcut is one phrase for the gateway, next to a shortcut it is single words. The first button pressed therefore puts it in quotes, a top-level "or" in brackets; removing the last filter undoes that.
- **Longer searches:** the gateway cuts at 500 instead of 100 characters, since several filters together are longer than 100.
- **Protocol:** unchanged. The editor always sends `searchCards.colors` empty now; the field stays until a phase raises the version anyway.
- **No scenario:** nothing changes at the table, and scenarios are boards of a game. To try it by hand: *Manage decks → Edit*, press colours and types, type `c=g mv<=1`, *Reset filters*.
- **Number 077:** 075 and 076 are taken by work on other branches.

## Work packages
- [x] Web: `searchFilters.ts` (write and read), `SearchFilters.tsx`, texts, Vitest
- [x] Gateway: longer searches, `DeckEditorTest` for what the buttons write
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] Looked at in the browser (1440×900, 1280×720, phone, German)
- [x] README screenshots checked
- [ ] CI green

## Status log
- 2026-12-23: Phase created after three drafts; built. Looked at in the browser (1440×900, 1280×720 German, phone 390×844); `scripts/check.sh` and `DeckEditorTest` green. README screenshots current: none shows the deck editor.

## Open items
- `searchCards.colors` is no longer used by the client; remove it with the next protocol version.
