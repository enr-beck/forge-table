# Phase 051 – Spectators

## Scope
Friends who are not playing could not follow a game. Now anyone with a room's invite code can watch it, read-only, with nothing hidden revealed.

- **Watch:** *Watch* next to *Join* on the start page; works in the lobby, during the game (the state arrives at once) and between the games of a match.
- **View:** the table as the players see it, but only the cards **every** player may see: no hand cards of either player, no face-down cards, no cards revealed to one player only. Game log, coin flips and game over too; no prompt, buttons or questions.
- **Players know:** the lobby lists who is watching; spectators appear in every `room` message.

Out of scope: a spectator choosing one player's view (would show that player's hand), chat, spectators of draft pod matches (their room code is not shown anywhere), a seat token for spectators (they simply watch again after a reload).

## Decisions
- **Visibility from Forge:** Forge's own spectator mode shows everything (`AbstractGuiGame.mayView` without local players returns true), so it is not used. `SpectatorFeed` holds a `ProtocolGuiGame` of its own whose `mayView` asks Forge's `CardView.canBeShownTo` for each player and allows a card only if all may see it; `mayFlip` never shows the other face of a face-down card. `ViewProjector.forSpectators` uses it; images with all players as viewers.
- **One feed per room, through seat 0:** seat 0 is always a human, its GUI holds the live game view. Every state, log or game over seat 0 gets triggers one update for all spectators (`Room.watchedSeatSent`); a fault there is caught so it can never stop the players' game.
- **Limit:** `FT_MAX_SPECTATORS` (default 4) per room; names unique among players and spectators.
- **Client:** `GameState.youId` is null for a spectator; the table seats the first player below with the hand face down, no prompt box, no clicks sent. The watched room is kept in session storage and watched again after a reconnect.
- **Protocol:** version 48 (renumbered from 43 at the merge with main, which took 44 for phase 050 and 47 for phase 054; 45–46 are held by other open branches): `watchRoom` (client), `watching` (server), `spectators` in `room`. `HiddenInfoTest.spectatorsSeeOnlyWhatEveryPlayerMaySee` covers it.

## Work packages
- [x] Gateway: `SpectatorFeed`, `Spectator`, `Room.watch/unwatch/watchedSeatSent`, `Session` watchRoom/leaveRoom, `FT_MAX_SPECTATORS`
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: *Watch* on the start page, waiting page, table for spectators, spectators in the lobby, game-over dialog without *Next game*
- [x] Tests: `HiddenInfoTest` (lobby spectator, latecomer, leave, no hands, no prompts), Vitest (reducer, table)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`, `docs/hosting.md`
- [x] README screenshots checked: `start.webp` renewed (Watch button)

## Status log
- 2026-12-21: Phase created and implemented; `scripts/check.sh` passes.

## Open items
- A spectator sees the game a moment after seat 0's player (same message), never before.
