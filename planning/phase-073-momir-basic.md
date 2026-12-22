# Phase 073 – Momir Basic and MoJhoSto

## Scope
A quick game without deck building was missing. Forge brings both modes (`GameType.MomirBasic`, `GameType.MoJhoSto`)
with decks, avatars and AI.

- **Gateway:** two more room modes; Forge builds every player's deck, the avatars start in the command zone.
- **Web:** both modes in the game-mode choice, no deck choice there or in the room, avatars open on the battlefield.
- **Scenarios:** a start-state file can name a game mode.

Out of scope: Vanguard with avatars of one's own choice, Two-Headed Giant, Planechase, Archenemy (backlog).

## Decisions
- **Owner, 2026-12-23:** both variants; 2 to 4 players; always 12 lands of each kind (Forge's own deck); start through
  the game-mode choice (not a tile of its own); avatars open among the permanents like emblems (not in the command zone
  pile, not as small cards beside the piles). Drafts: project files `momir-basic/`.
- **Life and hand size are Forge's:** 20 plus the avatars' printed numbers, so 24 and 7 cards in Momir Basic, 19 and 9
  in MoJhoSto (`RegisteredPlayer.forVariants`).
- **A deck sent to such a room is ignored, not refused:** whoever joins by code learns the mode only after the client
  has sent their deck. The answer is Forge's deck with 60 cards.
- **Card pool:** Forge draws from all creatures it knows, about 19,000, of them about 1.4 % from joke sets. Left as it
  is: leaving them out would be a rule of our own, or would hide those cards from the deck editor too.
- **Avatar cards** are recognised in the client by their type line (*Vanguard*), like planeswalkers for attacks.
- **Scenarios:** Forge's `GameState` empties the command zone and finds no Vanguard cards by name, so after applying
  the file the gateway lets Forge put the deck's avatars there again (`Player.initVariantsZones`). `# Mode:` in the
  file's head chooses the mode.
- **Protocol:** version 66 (64 and 65 are on open branches): `GameMode` gets `momirBasic` and `moJhoSto`. No new fields.

- **Not in the deck statistics (phase 071):** no deck of the player's is played, so such a game counts for none.

## Work packages
- [x] Gateway: `GameModes` (fixed deck), `Room`, `RoomRegistry`, `ScenarioGuide.mode`. Tests: `MomirGameTest`,
  `RoomRegistryTest`, `ScenarioGuideTest`
- [x] Protocol 66: both modes in `GameMode`, fixtures, contract test
- [x] Web: start page, room, battlefield, `de.json` and `en.json`. Vitest: `App.test.tsx`, `Lobby.test.tsx`,
  `GameTable.test.tsx`
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-momir`
- [x] `CHANGELOG.md`, README feature line, `docs/playing.md`, `docs/development.md`, backlog
- [x] `scripts/check.sh --full`
- [x] README screenshots: `start.webp` renewed (mode choice); the others show nothing of this phase

## Status log
- 2026-12-23: Phase created and built on `claude/momir-basic`; the owner chose from drafts. Main with phase 071 merged in, `scripts/check.sh --full` green (341 Java tests, 657 web tests).

## Open items
- Phase and protocol number: check again right before the pull request, other phases run at the same time.
