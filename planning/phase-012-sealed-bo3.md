# Phase 012 – Sealed and best-of-three

## Scope
After a draft, friends play single games and nobody keeps score. Sealed (everyone opens six boosters and builds from them) is the other classic limited format, and limited is normally played as best-of-three with sideboarding between games.

- **Gateway:** sealed pods (reproducible pools from the seed, AI seats build with Forge's sealed deck builder), matches between drafters/sealed players as Forge matches with up to three games and Forge's sideboarding between games, results back to the pod, standings.
- **Protocol:** pod format and match length, sideboard request, "next game" action, match score with `gameOver`, standings in the pod view; version 15.
- **Web:** format and match length in the draft lobby, sealed deck building (same deck builder), sideboard dialog between games, match score after each game, standings table in the pod.

Out of scope: prerelease packs, cubes, multi-set blocks, Swiss pairing or rounds (players still choose their opponents), timers between games, best-of-three for normal rooms (constructed).

## Decisions
- **Sealed pools from Forge's boosters, without `SealedCardPoolGenerator`:** its constructor asks the user for pool type, set/block and booster count through `SGuiChoose` dialogs, and its product list is private, so it cannot be used headless. `SealedPools` does what its block mode does for one set: six `UnOpenedProduct` boosters of the set's `SealedTemplate` per seat (`block.getCntBoostersSealed()` is 6 for normal sets). Each booster has its own seed, `derive(seed, "sealed-pack", seat, n)`, so a pool depends only on seed, set and seat. AI seats build with Forge's `SealedDeckBuilder` (as Forge's sealed mode does for its AI opponents), seeded with `derive(seed, "sealed-ai-deck", seat)`.
- **One pod for both formats:** `DraftPod` gets a `format` (`draft` / `sealed`). Sealed skips the drafting phase: start → pools → building. Lobby, seats, host, reconnect, deck builder (pool indices + basic lands, Forge's `DeckFormat.Limited` check), *Suggest lands* and pairing are shared. The pick log exists only for drafts; a sealed pod is reproduced by set + seed + seat count.
- **Best-of-three is Forge's match:** the pod's match length (`bestOf`, 1 or 3, default 3, host setting) goes to `GameRules.setGamesPerMatch`; the room's game type is `GameType.Draft` / `GameType.Sealed` (Forge's limited types: `DeckFormat.Limited`, sideboarding allowed). Between games Forge's `HostedMatch` waits for every human's `nextGameDecision`; the client's *Next game* sends `nextGame`, which the gateway passes on as `NextGameDecision.CONTINUE`. Forge then asks each human through `IGuiGame.sideboard(sideboard, main, message)` (`Match.prepareAllZones` → `PlayerControllerHuman.sideboard`), which becomes a `sideboard` request; Forge checks the result (`ENFORCE_DECK_LEGALITY`: at least the deck minimum) and asks again with an error if it does not fit. The AI opponent sideboards the way Forge decides for it. Who plays first in later games is Forge's question to the loser.
- **Basic lands in the sideboard:** a submitted deck gets 10 of each basic land in its sideboard (as Forge's sealed mode adds basic lands to the pool), so a player who sideboards into another colour can change the lands too. The deck builder's land fields stay as they are.
- **Fresh deck per match:** Forge's match changes the `Deck` object when someone sideboards. Each match gets a copy of the pod's deck, so every match starts with the deck the player submitted.
- **Leaving a match:** *Concede* gives up the current game only (Forge's concede); the match goes on. Leaving the room, or not coming back within the reconnect grace time, concedes the game and quits the match (`NextGameDecision.QUIT`); the opponent wins the match.
- **Results and standings:** the room reports a finished match (games won per seat from Forge's `Match`, winner = Forge's match winner, or the remaining player after a quit) to its pod. The pod keeps a list of results; standings per seat = matches won/lost, games won/lost, sorted by match wins, then fewer match losses, then game difference, then seat. Counting only, no rules.
- **Protocol:** version 15. `createDraft` / `configureDraft` + `format`, `bestOf`; `draft` + `format`, `bestOf`, `results`, `standings`; `gameOver` + `match` (game number, best of, wins per player, match over, match winner; null for normal rooms); request kind `sideboard` (main and sideboard as `DraftCard`s, reply `indices` = the new main deck as indices into main ++ sideboard); client action `nextGame`. Both sides, fixtures, contract test.

## Work packages
- [x] Gateway: sealed pools + AI decks (`SealedPools`) + JUnit test (reproducible, six boosters)
- [x] Gateway: pod format/bestOf, sealed start, Bo3 rooms (rules, next game, sideboard request, quit), results and standings + JUnit tests
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, version 15
- [x] Web: lobby settings, sealed building, sideboard dialog, match score and *Next game*, standings; texts in `i18n/de.json` and `en.json`, colours via `theme.css`; Vitest
- [x] Playwright smoke test still green
- [x] `CHANGELOG.md`, README, backlog

## Status log
- 2026-12-19: Phase created (owner chose "Sealed and best-of-three" from the proposed packages).
- 2026-12-19: Gateway done. `DraftPodTest` 10/10 (sealed lobby, hidden pools, same seed = same pool, standings order), `BestOfThreeTest` 2/2 (two games against the AI with *Next game*, sideboard swap, match result in the standings, fresh deck in the next match; leaving the room quits the match), full gateway suite green locally. Forge's `HostedMatch` handled the next game and the sideboard question through `ProtocolGuiGame` without changes.
- 2026-12-19: Web done; Vitest 200/200. Browser check (temporary Playwright script, not committed): sealed lobby, deck building, game 1 conceded → score and *Next game*, sideboard dialog, game 2 → match lost, standings in the deck builder. Changed after the check: score reads "Alex: 0 · AI 1: 1" (names ending in a digit made "AI 1 1" ambiguous); 10 of each basic land in the sideboard, otherwise nobody could change colours between games.
- 2026-12-19: CI green on `claude/project-thread-xij2ip` (run 50424881213): gateway (~90 s), AI vs AI, web, Playwright smoke test. PR against `main` opened, not merged.

## Open items
- (none yet)
