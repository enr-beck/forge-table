# Phase 081 – German card names

## Scope
New players know their cards by the German names, but everything at the table is English. Forge ships a list with the German names of about 30,500 card faces.

- **Show:** German names on cards, in lists, dialogs, stack, game log and Forge's questions.
- **Search:** the deck editor's card search and long lists of card names find both names.

Out of scope: German rules texts (outdated for older cards in Forge's file), German card images from Scryfall, token names, sorting deck views by German name (backlog).

## Decisions
- **Names only** (survey 2026-12-23): Forge's German rules texts of older cards are outdated.
- **Only the display changes:** decks and messages keep the English name, Forge's key. So deck lists work for everybody and nothing else needs the language.
- **Own reader instead of `CardTranslation`:** that one is one language per program (`planning/learnings/forge.md`).
- **`GET /card-names/de`:** the whole list once per browser (about 0.5 MB compressed), only for players who show German names. A name per card in the protocol would mean two names in every message.
- **Names in Forge's sentences** are replaced only in front of a card id ("Shock (82)"): without one, "Shock" or "Forest" may be an ordinary word or a land type. The game log mostly has no ids: there names of several words count anywhere, single words only if such a card is on the table (`germanNamesInLog`).
- **On card images** (owner, 2026-12-23): a band over the printed name on every card image, not only in the preview. Mana cost and artist line stay free.
- **Default** (owner, 2026-12-23): follows the interface language, so German names are on with the German interface.
- **Protocol:** version 79: `germanNames` in `searchCards`.

## Work packages
- [x] Gateway: `GermanNames`, route, search + `GermanNamesTest`, `StaticFilesTest`
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: `cardNames.ts`, `CardNames.tsx`, setting, all places that show names
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-german-names`
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked

## Status log
- 2026-12-23: Phase created and built; checked in the browser with placeholder images (Scryfall is blocked in the cloud). README screenshots current: they use the English interface, where nothing changes.
- 2026-12-23: main merged in (better drafts, winter look), protocol 76.
- 2026-12-23: main merged in (tutorial); the tutorial's notes name its cards through placeholders, as the table shows them.
- 2026-12-23: main merged in (commander suggestions, more preconstructed decks, texts of modes), protocol 79; the suggestions and their note show German names too.

## Open items
- Look at the name band on real card images on the owner's machine (old frames, full-art lands).
