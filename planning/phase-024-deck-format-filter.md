# Phase 024 – Filter saved decks by format

## Scope
The deck list only showed the format set by hand in the editor; whether a deck is legal anywhere else needed the editor and one format at a time.

- **Gateway:** checks a batch of decks against every format the editor offers, with the same Forge checks as the editor (`DeckCheck.legalFormats`).
- **Web:** each row of *My decks* shows the formats Forge finds the deck legal in; a format filter above the list.

Out of scope: Commander (own deck rules, see backlog *Commander with more than two players*); format filter in long choice lists (separate backlog entry).

## Decisions
- **Same verdict as the editor:** `DeckCheck.legalFormats` runs `DeckFormat.Constructed` (60 cards, 4 copies, sideboard size) once and then each format of `DeckFormats`, as `DeckCheck.check` does. Forge's `GameFormat.Collection.getAllFormatsOfDeck` is not used because it skips the general deck rules. A deck with unknown cards or an unreadable list is legal nowhere.
- **Display (owner, 2026-12-19):** all legal formats as chips, in Forge's order.
- **Format set by hand (owner, 2026-12-19):** kept; the editor checks against it with Forge's reasons as before. In the list its chip stands out, or appears struck through ("not Pioneer") when the deck is not legal there.
- **Cache (owner, 2026-12-19):** results stay in memory only (reducer), keyed by deck id plus a fingerprint of the text, so only a changed list is asked again; after a reload everything is asked once more. Formats change with Forge versions, and the check is cheap.
- **Size limit:** the client sends at most 32 000 characters of deck text per message (half of the default `FT_MAX_MESSAGE_BYTES`), more decks go in further messages. No new setting: the message size and rate limits already bound the work per connection.
- **Offline:** no chips and no filter without a connection (the select is disabled with a hint).
- **Protocol:** version 24: `checkDeckFormats` (client) / `deckLegality` (server), both sides + fixtures + contract test. No hidden information involved (the client's own deck lists).

## Work packages
- [x] Gateway: `DeckCheck.legalFormats`, `Session` answers `checkDeckFormats` + JUnit (`DeckEditorTest`: agrees with `check` for every format)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: chips and filter in `DeckManager.tsx`, `decks/deckLegality.ts` (keys, batches), texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked (no image shows *My decks*)

## Status log
- 2026-12-19: Phase created; decisions on display, hand-set format and cache taken by the owner.
- 2026-12-19: Implemented. `check.sh full` green (271 web, 136 Java tests); deck list looked at in the browser (`browser-check`). Screenshots current: no README image shows *My decks*.

- 2026-12-19: Phase done; CI green on the merged head, merged into main at the owner's request.

## Open items
- Protocol 24 is also claimed by the parallel keyword-explanations branch: that branch renumbers (main was at 23 when this merged).
