# Phase 071 – Wins and losses per deck

## Scope
Nothing remembers how a deck did.

- **Web:** counts each finished game for its deck; one line at the deck (start page, *My decks*) and a table of all decks (*My decks → Statistics*).

Out of scope: draft and sealed, statistics per opponent, a history of single games.

## Decisions
The owner was asked five questions (2026-12-22); built after the recommendations, **answers still open**:
- **What counts:** friends and AI, shown separately (at least one other person = friends).
- **Which decks:** own, sample and Forge's decks with an unchanged list.
- **Without a personal code:** counted in the browser, taken along once there is a code.
- **A changed deck** keeps its score; a button resets it.
- **Looks:** short line at the deck plus the table (drafts A + C).

Technical:
- **Protocol:** unchanged. Who won is Forge's `gameOver`; the client only counts. The gateway keeps the entry unread like the rest of the profile.
- **A list of games, not counters** (`decks/deckStats.ts`): the profile's merge (phase 065) puts lists together item by item, so two devices add up. The id (room code, seat, game) keeps a game from counting twice after a reload. At most 5000 games, the oldest go first.
- **The played deck** is remembered per tab when its list is sent (`PLAYED_DECK_KEY`). Forge's decks are recognised by a fingerprint of their text, since only the text survives a reload.
- **Out while others play on** (3–4 players) is a loss at once, because the player may leave before the end.

## Work packages
- [x] Web: counting, line, table, reset, texts, tests
- [x] `docs/playing.md`, `CHANGELOG.md`
- [x] README screenshots checked: current (the line shows only after a game)
- [ ] The owner's answers built in where they differ
- [ ] Final phase number just before the pull request

## Status log
- 2026-12-22: Phase created and built; checked in the browser with real games (concede, reload, one of Forge's decks).

## Open items
- To try by hand (nothing shows at the table, so there is no scenario): `./scripts/dev.sh`, play a game against the AI, concede, look below the deck on the start page.
