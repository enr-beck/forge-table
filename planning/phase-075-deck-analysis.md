# Phase 075 – Deck analysis and decks from links

## Scope
Forge has several deck tools the client did not use (survey of 2026-12-23). This phase brings in those that belong together:

- **Decks from links:** Moxfield, Archidekt, TappedOut, MTGGoldfish; in *My decks* and at the deck field of the start page and the room.
- **Deck analysis** in the deck editor: mana curve, average mana value, coloured symbols against the lands for each colour, cards the deck's colours cannot pay for.
- **Commander bracket:** the lowest bracket Forge finds fitting, with its reasons; in the room the number next to each player.
- **More formats to check against:** Premodern, Canadian Highlander, PreDH.

Out of scope: game modes for the three formats (a Premodern deck plays in Constructed, a PreDH deck in Commander), private decks behind a login, keeping a deck in step with its link.

## Decisions
- **Owner, 2026-12-23:** the link field stands in *My decks* and at the deck field; the bracket is shown to everybody in the room before the game; the analysis is a view of its own in the editor beside cards, list and text (instead of a column beside the deck).
- **Bracket in the room is only the number:** Forge's reasons name cards of the deck, so they stay with its owner (editor).
- **Links:** `forge.deck.RemoteDecks` (our class in Forge's package, because the readers are package-private) picks Forge's reader by the exact host name. The readers take only the deck's id from the link and ask fixed addresses, so a link cannot make the gateway call any other address. Forge's `DeckUrlLoader.load` is not used: it writes into Forge's deck folder and refuses decks with a card it does not know.
- **Unknown cards** of a linked deck stay in the list, so the editor names them; "Front // Back" becomes Forge's front name.
- **Uncastable cards** come from `DeckManaBase.availableColors` and `CardRules.canCastWithAvailable`, not from `DeckManaBase.uncastable`: that one also lists cards Forge's AI cannot play.
- **PreDH** is Commander's rules plus Forge's PreDH card pool and banned list. Canadian Highlander's points are Forge's own text.
- **Protocol 68:** `analysis` and `bracket` per deck in `deckLegality`, `bracket` per seat, new messages `loadDeckLink` and `deckFromLink`.
- **Settings:** `FT_DECK_LINKS_ENABLED` (true), `FT_MAX_DECK_LINKS` (4).
- **No table scenario:** nothing changes at the table.

## Work packages
- [x] Gateway: `RemoteDecks`, `DeckLink`, `DeckLinks`, `DeckAnalyser`, formats + `DeckLinkTest`, `DeckAnalyserTest`
- [x] Protocol, fixtures, contract test
- [x] Web: `DeckLinkField`, `DeckAnalysisView`, bracket in the room, texts
- [x] Docs, `CHANGELOG.md`
- [x] README screenshots: none affected

## Status log
- 2026-12-23: Built on branch `claude/deck-analysis`; editor, start page and a Commander room with two players checked in the browser. `check.sh --full` green (364 gateway, 682 web and protocol tests). README screenshots current: none shows the changed places.

## Open items
- The deck sites are blocked in the cloud workspace: `DeckLinkTest` uses invented answers in the shape Forge's readers expect. Load one real deck per site on the owner's machine; a site that refuses the gateway shows its HTTP status in the message.
