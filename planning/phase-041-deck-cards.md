# Phase 041 – View a deck's cards

## Scope
Choosing a deck on the start page, from Forge's decks or in My decks showed only a text list or a name: there was no way to look at the cards themselves before playing (owner, 2026-12-20: "in der Deckauswahl die Karten des Decks anschauen").

- **Dialog "View cards":** commander, main deck grouped by card type, sideboard; each card once with its number of copies, as an image (or Forge's text), large preview on hover. Names Forge does not know are listed below.
- **Where:** next to the deck list on the start page (the deck in the deck field), on a picked deck in Forge's decks (start page and My decks), on every deck in My decks and in the sample deck list.

Out of scope: sorting by mana value, deck statistics (curve, colours per card), the AI's chosen deck on the start page.

## Decisions
- **Cards from Forge:** the gateway looks up each name with `CardDb.getCard(name)`, the lookup Forge uses when it loads a deck and that `DeckCheck` uses to tell known from unknown names, and sends a `DraftCard` (the type the deck editor's search already uses). The client never guesses a card.
- **Groups:** by the first word of creature, planeswalker, battle, instant, sorcery, artifact, enchantment, land found in Forge's type line (display only); cards still on their way or unknown go to "other". Within a group by name.
- **No new limit:** a lookup is one hash lookup per name; the message size limit (`FT_MAX_MESSAGE_BYTES`) already bounds a request.
- **Protocol:** version 35 (34 = Brawl, phase 040): `lookupCards { names }` → `cardLookup { cards: FoundCard[] }`, `FoundCard = { name (as asked), card: DraftCard | null }`. No hidden information: only names the client sent, no game state.

## Work packages
- [x] Gateway: `deck/CardLookup`, `Session` answers without a room + JUnit (`DeckEditorTest`)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `DeckCardsDialog`, `useDeckViewer`, `decks/deckCards.ts`, buttons in start page, `PreconBrowser`, `DeckManager`, `SampleDeckBrowser`; texts in `de.json` and `en.json`
- [x] Browser check (start page deck, a precon)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: none shows the start page or the deck dialogs, so they are current

## Status log
- 2026-12-20: Phase created and implemented. `check.sh protocol`, `java DeckEditorTest`, web tests of `components/decks` green; browser check shows the dialog for the izzet sample deck and *Abzan Siege* (text cards, no Scryfall in the cloud workspace).
- 2026-12-20: Owner: with *Standard card art* on, the dialog still showed special versions. Cause in `StandardArt.keyFor` (also at the table): it looked only at the first art of the newest core/expansion/reprint set (`getCardFromEditionsReleasedBefore`, art index 0); when that was a special version, it kept the original art. Now the newest regular printing among all of the card's printings. `?art=standard` answers are cached a day instead of a year, and the client adds `rev=2` to skip the year-long cache. Left as it is: Forge marks Universes Beyond sets as `Expansion`, so their printings count as regular (no marker in Forge's edition files).

## Open items
- Look at the dialog with real card images on the owner's machine.
