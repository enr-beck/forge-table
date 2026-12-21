# Phase 034 – Scenario tests from Forge game states

## Scope
The gateway game tests play from decks and seeds, so many of Forge's decisions are never reached (JaCoCo survey 2026-12-19:
modal spells, X costs, "may" triggers, kicker, colour/name/type choices, coin flips, stack targets, …). A test that starts
from an exact board reaches each decision in a few seconds, deterministically.

- **Harness:** a game can start from a Forge game-state file (`forge.game.GameState`, the format of Forge's puzzles).
  Test state files under `apps/gateway/src/test/resources/scenarios/*.txt`.
- **Scenario tests:** one small test per decision: the request the browser gets (kind, options, hidden info) and that
  the answer changes the game as expected.
- **RequestMapper routes never run:** `confirm`, `showConfirmDialog`, `showOptionDialog`, `showInputDialog`,
  `chooseSingleEntityForEffect`, `chooseEntitiesForEffect`, error paths of `assignGenericAmount`.
- **JaCoCo before/after** in this file.

Out of scope: a puzzle mode for players (goals, puzzle list in the client).

## Decisions
- **Start state = setting `FT_START_STATE`** (path to a state file, default empty = normal game). Same mechanism for
  tests (`GatewaySettings.startState`) and for `browser-check` scenes. A game started that way uses Forge's game type
  `Puzzle` (Forge then skips the mulligan and the first player is seat 0) and starting hands of 0 cards; the state file
  replaces every zone.
- **Where `applyToGame` runs:** in `HostedMatch.setStartGameHook`, i.e. on Forge's game thread inside
  `PhaseHandler.setupFirstTurn`, before anyone gets priority – as Forge's own puzzle mode does. Details in
  `planning/learnings/gateway-tests.md`.
- **No rules logic:** the gateway only hands the file to Forge; the tests ask Forge's decisions through the normal
  protocol.
- **Protocol:** unchanged (unless a scenario shows a missing piece; then logged below).

## Work packages
- [x] Gateway: `FT_START_STATE` (Config, `.env.example`, `GatewaySettings.withStartState`), Room applies the state on the game thread
- [x] Test harness: `Scenario` helper (start from a state file, click/answer/wait helpers, settle, reconnect), learnings note
- [x] Common scenarios (`ScenarioCommonTest`): modal spell, X cost from the list and typed ("Other..." = `showInputDialog`), "may" trigger, kicker, buyback
- [x] RequestMapper routes never run (`RequestMapperRoutesTest`, unit tests): `confirm`, `showConfirmDialog`, `showOptionDialog`, `showInputDialog`, `chooseSingleEntityForEffect`, `chooseEntitiesForEffect`, `assignGenericAmount` errors
- [x] Choices (`ScenarioChoicesTest`): colour, card name, creature type, sacrifice, coin flip call, MDFC land face, flashback
- [x] Stack and mana (`ScenarioStackTest`): counterspell on a stack item, mana pool (`useMana`), undo, convoke, trigger order
- [x] Combat (`ScenarioCombatTest`): attack a planeswalker and a battle
- [x] JsonGuiRemote paths (`ScenarioRemoteTest`): reply timeout fallback (`requestCancelled`), resend after reconnect, incorrect-click warning (`flashIncorrectAction`)
- [x] Every new game test with seeds 101, 202, 303 and `random`; `check.sh full`; CI green
- [x] `browser-check` skill: state files work as scenes (tried with `modal-spell.txt`)
- [x] JaCoCo before/after
- [x] `CHANGELOG.md` (tests, new setting), `docs/hosting.md` (`FT_START_STATE`)

## Status log
- 2026-12-19: Phase created.
- 2026-12-19: Harness and 22 scenario tests in 5 classes + 8 RequestMapper unit tests, all green with seeds 101, 202, 303
  and random (each class ~15–45 s). Findings below. Visual check: `FT_START_STATE=…/modal-spell.txt` + `browser-check` shows
  the mode dialog. Screenshots current (no change in `apps/web/src`).
- 2026-12-21: Scenarios for phases 050/051/053 (with the fuzz extension, see phase 037): `eliminate-multiplayer` (three
  players: the bot bolts p1 out, the game goes on with p2 next, a spectator who came in late sees the bolt but no hand,
  library or face-down card), `ScenarioMultiplayerTest.concedingWhileForgeWaitsForYouLetsTheOthersPlayOn` (the frozen
  game the fuzz test found), `PuzzleGameTest.aSpectatorSeesThePuzzleBoardButNotTheHandOrLibrary` (a puzzle room starts
  at once, so its spectator always comes in late). `Scenario.watch()` adds a spectator to any scenario. Note: an own
  face-down card in exile stays hidden from its owner too (Forge: nobody may look at it without an effect).

## JaCoCo before / after
Full gateway suite, JaCoCo 0.8.12 agent (`_JAVA_OPTIONS=-javaagent:…`, the pom fixes surefire's argLine), report over
`target/classes` and `forge-gui-2.0.16.jar`. Before = `/mnt/project-files/coverage/forge-decisions-coverage.md` (main f9c5c75+PR 18).

| | before | after |
|---|---|---|
| `forgetable.gateway.forge` (lines) | 84 % | 90 % (RequestMapper 97 %, JsonGuiRemote 88 %, ViewProjector 91 %) |
| server / protocol / deck / draft | 87 / 97 / 97 / 82 % | 87 / 98 / 97 / 82 % |
| RequestMapper routes never asked | 6 | 0 |
| JsonGuiRemote: reply timeout, `resync`, `flashIncorrectAction` | never | run (`showErrorDialog` still never) |
| ViewProjector `findClickableCard` for stack/selection | never | run |
| Inputs never used | InputSelectStackItems, InputSelectCardsForConvokeOrImprovise, InputChooseStartingHand, … | InputChooseStartingHand, InputPlaybackControl, MassSelectMode |

"Common" PlayerControllerHuman decisions that were never reached, now: chooseModeForAbility, announceRequirements, confirmTrigger,
chooseOptionalCosts, chooseColors, chooseCardName, chooseSomeType, choosePermanentsToSacrifice, chooseBinary,
chooseSingleCardFace, selectStackItem, undoLastAction, chooseCardsForConvokeOrImprovise **reached**; still not: chooseNumber
(X goes through announceRequirements), chooseColor (single colour variant), choosePermanentsToDestroy, chooseFlipResult (only with
several flips), orderBlockers/orderAttackers (legacy rule, see below), chooseManaFromPool (pool mana is paid through
InputPayMana), chooseCardsForEffect, confirmAction.

## Findings
- **Convoke:** Forge's convoke prompt (`InputSelectCardsForConvokeOrImprovise`) puts no candidates into its selection (only
  the chosen creatures), so the client marks nothing; a click on a creature still works. Deriving the candidates would be
  rules logic in the gateway, so left as it is (backlog candidate: ask Forge for them, if it ever offers them).
- **Colour names** come from Forge in upper case ("WHITE", "BLUE", …) in the colour choice; the coin-flip buttons say
  "heads"/"tails" in lower case. Display only; a translation of Forge's choice labels would be a separate change.
- **Damage assignment order** (`orderBlockers`/`orderAttackers`): Forge 2.0.16 asks only with the legacy rule
  `GameRules.hasOrderCombatants` (off; current rules have no damage order). Nothing to test.
- **`confirm`, `showOptionDialog`, `showConfirmDialog`:** Forge calls them only in its mobile port (`isLibgdxPort`), for a
  preference we do not use (mana-floating warning) or in dev tools; `chooseSingleEntityForEffect`/`chooseEntitiesForEffect`
  only for options outside battlefield and hand (e.g. heist). Unit tests instead of game tests.
- **`showErrorDialog`** comes only from sideboarding with an invalid deck (Bo3 in drafts); not covered yet.
- **Battle in a state file:** applying the file already asks the controller (replacement effects, protector).

## Open items
- `showErrorDialog` (invalid sideboard) and the adventure / split-card faces have no scenario yet.
- Still unreached decisions (table above): candidates for the next scenarios (e.g. "destroy one of your permanents", "choose a number" spells, Krark's Thumb for chooseFlipResult).
