# Phase 050 – Commander with 3–4 players

## Scope
A room has exactly two seats today (`Room.seats = new Seat[2]`) and the table shows only you and the first other player
(`seats()` in `apps/web/src/game/display.ts`). Commander, Brawl and Oathbreaker are played in groups, so friends want to
play with three or four at one table.

- **Rooms:** the host chooses 2–4 seats for a Commander, Brawl or Oathbreaker room; still-empty seats can be filled
  with Forge's AI at the start (as in draft pods).
- **Gateway → Forge:** only the player count and the players change; starting life and command zone come from Forge
  (`RegisteredPlayer.forVariants(playerCount, …)`).
- **Table:** your half large at the bottom, opponents side by side at the top in turn order, one in focus.
- **Attacking:** choose the defender (player or planeswalker) per attacker the way Forge's `InputAttack` expects.
- **Eliminated players:** keep watching with their own filtered view, may leave.

Out of scope: Constructed and Tiny Leaders with more than two players; best-of-three in rooms with more than two
seats; stops per opponent; spectators (backlog); team formats (Two-Headed Giant, Archenemy).

## Decisions
- **Seats (owner, 2026-12-20):** the host picks 2–4 seats when creating a room (default 2, so today's rooms stay as
  they are). One code path for every count.
- **AI seats (owner, 2026-12-20):** at the start the host can fill every still-empty seat with an AI player, as in
  `DraftPod`; its deck is chosen or built by Forge as in today's vs-AI rooms of that mode.
- **Formats (owner, 2026-12-20):** more than two seats only for Commander, Brawl and Oathbreaker. Constructed and Tiny
  Leaders stay two-player. Starting life per format and player count is Forge's (`forVariants`: Brawl 25 in a duel,
  30 with more players).
- **Match (owner, 2026-12-20):** rooms with more than two seats play single games only (no Bo3, no sideboarding).
- **Layout (owner, 2026-12-20):** your half stays large at the bottom; opponents side by side at the top in turn
  order. Clicking one makes it large, the others shrink to a strip (name, life, commander damage, hand and library
  counts, small battlefield). The active or attacking opponent is focused automatically unless one is pinned by a
  click. Browser mockup (`browser-check`) before polishing.
- **Attacking (owner, 2026-12-20):** click an opponent or planeswalker to make it Forge's current defender
  (`selectPlayer`/`selectCard`, Forge accepts or flashes), then click creatures as today. Dragging a creature onto a
  player or planeswalker sends both clicks in that order. The gateway sends Forge's current defender (the selection of
  `InputAttack.getSelection()`), so the client only marks it; arrows show each attacker's defender (already in
  `AttackerState.defender`). The client never decides who may be attacked.
- **Eliminated players (owner, 2026-12-20):** they stay at the table with the same filtered view, see a "you are out"
  notice and may leave at any time without affecting the game; the result shows when the game ends.
- **Phase stops (owner, 2026-12-20):** keep "own turn / opponent's turn"; "opponent's turn" applies to every
  opponent. Forge's own stops (attacked, spell cast) stay.
- **Protocol:** version 44 (skill `protocol-change`; 40 on the original branch, renumbered as main took 40–43): `seats` in `createRoom`, new `fillWithAi` (WP 1); `out` per
  player (WP 2, Forge's `PlayerView.getHasLost()`). No field for the current defender: Forge's
  `InputAttack.getSelection()` already puts it into `selection.chosen` (found in WP 1).
- **Who starts (found in WP 1):** with more than two players Forge does not ask "play first?" but lets the coin toss
  winner click a player ("Who would you like to start this game? (Click on the portrait.)"): a `selection` with all
  players as `targets` and no button enabled. The web client must let players be clicked there (check in WP 3).
- **AI seats of a vs AI room:** with `opponent: "ai"` every other seat is an AI; the first gets `aiDeck`, the others a
  random deck of Forge for the mode (Commander: a random commander precon). AI names are made unique per room.

## Work packages
- [x] **WP 1 – Gateway rooms/seats** (with the room part of the protocol, since the game tests drive rooms over the
  wire): `Room` with 2–4 seats (allowed only for Commander/Brawl/Oathbreaker), host fills
  empty seats with AI, single games for more than two seats, `forVariants(seats.length, …)` unchanged otherwise;
  limits via `Config`/`FT_` if a new one is needed. JUnit test: 4-player game (bots and/or AI, `TestSeed`, any draw,
  time limits as in the other game tests).
- [x] **WP 2 – Protocol:** `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test;
  `HiddenInfoTest` extended to a 4-player game (no hand or library order of any other player, no face-down cards of
  others).
- [x] **WP 3 – Table layout:** mockup in the browser first, then `seats()`/`GameTable.tsx`/`battlefield.ts` for up to
  three opponents with focus; lobby with seat count and "fill with AI". Texts in `i18n/de.json` and `en.json`, colours
  via `theme.css`. Vitest.
- [x] **WP 4 – Attack choice:** current defender marked, click and drag onto players/planeswalkers, arrows per
  defender. Vitest, gateway test that a chosen defender reaches Forge.
- [x] **WP 5 – Eliminated players:** notice, leave without ending the game, result at the end. Gateway test.
- [x] Playwright smoke test still green
- [x] Version, `CHANGELOG.md`, `docs/playing.md`, README ("one against one" line)
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9): current (the changes show only with more than two players)
- [x] `scripts/check.sh` green; `--full` at the end; CI via push to the phase branch and `ci-watch`

## Status log
- 2026-12-20: Phase created; decisions settled with the owner (see Decisions). Next: WP 1, starting with what
  `Room.startGame` passes to Forge (`GameType`, `RegisteredPlayer.forVariants`, `GameRules`).
- 2026-12-20: WP 1 done. Gateway → Forge needed no change: `startGame` already registers every seat with
  `forVariants(seats.length, …)` and `GameRules(type)`; only the seat count, AI seats and validation are new
  (`Room`, `RoomRegistry.create/fillWithAi`, `GameModes.allowsMultiplayer`). Protocol 44: `seats`, `fillWithAi`; the
  start screen sends `seats: null` until WP 3. Tests: `RoomRegistryTest` (+3), new `MultiplayerCommanderGameTest`
  (2 bots + 2 AI via fillWithAi, 40 life, commanders, every player gets a turn, a concede leaves the game running;
  ~18 s, green with seeds 101, 202, 303, random). `TestClient` answers a player choice with no button (who starts).
  `scripts/check.sh` green.
- 2026-12-21: Phase done. CI of the merge into main (9a7da54, PR #60) green in every job: all gateway tests, web
  tests, build and the Playwright smoke test; main's CI is still green today (b5a5fe4).

## Open items
- A room whose humans have all lost or left keeps running its AI-only game until Forge ends it (no harm, but it holds a game thread).
- 2026-12-20: WP 2 done. Forge's `GameView` keeps its player list from the game's start (`updatePlayers` only in
  the `Game` constructor), so a player who lost stays listed; the gateway now sends Forge's mark as `out`. The open
  item from WP 1 was wrong and is removed. `HiddenInfoTest#withFourPlayersNoBotSeesAHiddenCardOfTheOtherThree`: start
  state `scenarios/hidden-info-four.txt` (p0–p3, each with a hand card, a library and a face-down card), 2 bots + 2 AI;
  no message to a bot names a hidden card of the other three. Found and fixed on the way: (1) a face-down card carried
  the `setCode` of the card below (now null, checked on every state); (2) start-state games had a maximum hand size
  of 0, because Forge takes the starting hand of 0 as maximum too; restored after applying the state as Forge's puzzle
  mode does. Scenario, face-down, hidden-info and multiplayer tests green (40 tests). CI of WP 1 green.
- 2026-12-20: WP 3 mockup (not ticked yet). Start page: *Players* 2–4 for Commander, Brawl and Oathbreaker
  (`start.players`, stored in `forge-table.players`); lobby: host button *Fill free seats with the AI*. Table:
  `seats()` returns `opponents` in turn order (after you), `focusedOpponent()` picks the large one (pinned → active →
  Forge's chosen player → previous; players who are out only when pinned); `GameTable` renders `.opponents` with an
  `OpponentSlot` per opponent (⤢/📌 button pins), small ones as `PlayerArea compact` (hand only as "Hand N" unless Forge
  shows a card). Colour `--color-surface-shade`. Vitest for `seats`/`focusedOpponent`; check.sh green. Mockup scene
  (scratchpad, `FT_START_STATE` with p0–p3, `FT_CHROMIUM=/opt/pw-browsers/chromium`) shown to the owner. Forge asks
  each AI deck's "AI can't play these cards well" notice before a start-state board appears: scenes must confirm it.
  Waiting for the owner's verdict on the mockup. Known for polishing: names cut off in small columns, small
  battlefields use their height badly.
- 2026-12-20: Moved onto main as phase 048 / protocol 41 (main took 047 and 40 meanwhile; thread "Add Commander for
  3–4 players"). Backgrounds and card backs per opponent are looked up by player name (Forge's names = seat names).
- 2026-12-20: Owner approved the focus layout from the mockup screenshots. WP 3 polish: small opponents get a smaller
  life badge and zone counts without labels, so names fit at 1440 px; full name on hover.
- 2026-12-20: WP 4 done. Click a player/planeswalker/battle, then creatures, already worked (Forge's InputAttack);
  new: drag a creature Forge offers as attacker onto an opponent, planeswalker or battle sends defender click then
  creature click (`attackActions`, `attackerCandidates`; planeswalker/battle drop zones by type line, Forge still
  decides). `ScenarioMultiplayerTest` (state `attack-multiplayer`, 3 players): each creature hits the player clicked
  before it. `Scenario.startCommander`; start-up notices with max 0 are answered with no option.
- 2026-12-20: WP 5 done. Found: a concede cancelled every open question in the room (fine with two players, where the
  game ends), so with more players another player's dialog was cancelled. Now only the conceding player's questions
  end unless at most one other player is still in; a player who already lost is not conceded again on leaving. Client:
  out players dimmed and marked, "you are out" note, *Leave table* instead of *Concede*. `MultiplayerCommanderGameTest`
  extended (host watches after conceding, leaving keeps the game going) and fixed: it read `lastState().path("state")`,
  which is always missing, so its turn checks passed trivially.
- 2026-12-21: main merged in again (phase 048 = card overlay and table actions, protocol 41 = coin flip, 42 = overlay
  and draw offer): renumbered to phase 049 / protocol 43. Out players see no *Offer draw* button.
- 2026-12-21: main merged in once more (phase 049 = sounds, protocol 43 = `gameEvents`): now phase 050 / protocol 44.
- 2026-12-21: Checked "Attack with all" with 3 players: Forge's `alphaStrike` (second button of `InputAttack`, built in
  phase 046) sends every creature at the current defender, so clicking an opponent first picks the target. Covered by
  `ScenarioMultiplayerTest.attackWithAllGoesToTheOpponentClickedFirst`; no code change needed.
- 2026-12-21: Two flaky gateway tests on main traced to this phase's multiplayer games: two concedes at once ran side by side (`InputGate` now runs one `runWhenGameWaits` action at a time), and a game whose humans were all out played on after its room was closed (`Room.close` ends it). Details in `learnings/gateway-tests.md`; open questions about asking players who are out in `backlog.md` (B, D).
