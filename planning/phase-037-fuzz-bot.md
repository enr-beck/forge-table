# Phase 037 – Seeded fuzzing bot

## Scope
The game tests check chosen situations; nothing plays many varied games through the protocol and looks for the
crashes and stalls nobody thought of. AI-vs-AI games repeat per seed (phases 030/031), and a measurement on
2026-12-19 showed that in bot-vs-AI games random numbers are drawn only on Forge's game thread and its
"Game AI Eval" threads, so a bot that acts only when Forge waits for it should make bot-vs-AI games repeatable too.

- **Fuzz bot (test code):** plays one seat through the WebSocket like a browser. Whenever Forge waits for it, it
  picks a random option from what the gateway offers (enabled buttons, cards and players the selection lists, stack
  items offered as targets, request options and amounts within the stated limits), driven by its own seed.
- **Runner:** a JUnit test plays N games bot vs AI with sample decks on both sides and reports every game that
  stalls, throws (Forge's "Report a crash"), gets a protocol error, or ends without `gameOver`. A failure writes the
  seeds, decks and transcript and prints the one command that repeats exactly that game.
- **Repeatability check:** one game played twice must give the same decisions and states.
- **Nightly CI job** with a larger count that uploads failures as an artifact.

Out of scope: scenario tests for specific decisions (own phase: scenario tests from Forge game states); two fuzz
bots against each other; draft/sealed and best-of-three.

## Decisions
- **When the bot acts:** only when Forge waits for it: an open request, or a prompt shown after its last action
  (buttons with something enabled, or a selection with something to click). Forge's "waiting for the opponent"
  display (both buttons disabled, no selection) is no prompt. A prompt's display is several messages without an end
  marker, so the bot decides once nothing has come for `fuzz.quietMillis` (100 ms); while Forge waits for the
  player its game thread is parked, so the wait only decides *when* the bot acts, never *what* it sees. A click Forge
  ignores without sending anything is answered again after `fuzz.ignoredClickMillis` (1.5 s) without any message.
  An explicit "Forge waits for you" message would remove both waits but changes the protocol; not done.
- **Weights:** OK 5, Cancel 1, everything else together 4 (shared evenly). Never Cancel at a priority prompt: it is
  "End Turn", after which Forge passes by itself while showing a Cancel prompt (timing-dependent, see status log).
- **AI without Monte Carlo (owner, 2026-12-19):** fuzz games load Forge's AI profiles with `FLAT_MC_ENABLED=false`
  (`FuzzAiProfiles`, test only), because the time-limited rollouts make the AI decide differently under CPU load.
  The AI plays weaker; repeatable failures matter more here.
- **Opponent and decks:** Forge's AI, random sample deck on each side (`decks/*.txt`, not `backup/`), random AI
  level (default, normal, hard, hardest). The bot concedes after turn `fuzz.maxTurns` (30); a long game is no bug.
- **Crashes:** Forge catches many exceptions and only reports them; `HeadlessGuiBase` now counts its crash reports,
  and a game with a new one fails.
- **What it may do:** only what the protocol offers; it never computes legality (CLAUDE.md section 1). Where the
  protocol states limits (min/max, total, lethal, allowed places), the reply keeps them.
- **Limits:** -D properties of the test (`fuzz.*`), defaults in one place (`FuzzSettings`). They are test parameters,
  not operational limits of the gateway, so not in `Config`.
- **Protocol:** unchanged.

## Work packages
- [x] Fuzz bot on the WebSocket (`FuzzBot`), own seed, options only from the protocol
- [x] Runner `FuzzTest`: default 3 games in normal CI, `-Dfuzz.games=…`, failure report and repeat command
- [x] Repeatability test `FuzzRepeatTest`: one game twice, same decisions and states
- [x] Nightly workflow `fuzz.yml` with 100 games, failures as artifact (tried on the branch with a temporary push trigger)
- [x] Larger run; fix gateway bugs with a regression test, Forge bugs into `backlog.md` with the repeat command
- [x] `CHANGELOG.md`: nothing (the one gateway bug found was fixed on `main` by phase 032 meanwhile)
- [x] `docs/development.md`: commands

## Status log
- 2026-12-19: Phase created.
- 2026-12-19: Bot, runner, repeat test. 25 games with run seed 1 (first version of the bot): no failure. The bot
  pressed Cancel ("End Turn") far too often, so weights were added; then 2 of 6 games stalled after the bot left
  Forge's "which half of this card?" / "which mana ability?" choice empty: Forge keeps the old prompt open and sends
  nothing new. Not a gateway bug (the web client keeps the old buttons), a gap of the bot: it now answers the old
  prompt again. 6 games then clean, no protocol error, no crash report. `FuzzRepeatTest` identical on 2 CPUs
  (`taskset -c 0,1`) after the AI's random name was also taken out of stack texts.

- 2026-12-19: First trial of the nightly workflow on the branch (4 games, run seed 39055492): one game stuck in a
  mana payment, every click ignored until the time limit. Cause in the gateway: paying with *Great Hall of the
  Biblioplex* runs its mana ability on a second game-pool thread, which asks "pay 1 life?" while the game thread
  stays parked on the payment; `InputGate` kept only one waiting input, so answering the question made it forget the
  payment, and every later click on it waited forever. Fix: `InputGate` keeps a stack of waiting inputs; regression
  test `InputGateTest.aClickGoesThroughAfterAnInputInsideAnotherInput` (fails without the fix). The repeat command
  (`-Dfuzz.gameSeed=8661876 -Dfuzz.botSeed=153869964 -Dfuzz.deck=izzet.txt -Dfuzz.aiDeck=mono-black.txt
  -Dfuzz.aiLevel=hard`) now ends with gameOver. Locally (JDK 21) the same seeds got stuck in turn 7 on another card,
  on GitHub (JDK 17) in turn 6: the game is the same per machine, not across JDKs (not looked into further).

- 2026-12-19: CI green on f472ab4 (gateway tests 7 min 18 s with the 3 fuzz games and `FuzzRepeatTest`; job limit
  raised to 30 min, surefire to 20 min). Second trial of the nightly workflow with the same run seed: 4 of 4 games
  end with gameOver; the three games that were fine before played exactly as in the first trial (same turn and
  number of decisions), so a repeat command works on GitHub. Trial trigger removed again.

- 2026-12-19: Renumbered from 032 to 036 (and then to 037, as 036 went to the game log): `main` took 032 for the bot run (`RandomBot`, `BotRunMain`), merged
  while this phase ran, and 033–035. The bot run had found and fixed the same stuck payment with the same
  `InputGate` stack; on merging `main` its version, test and changelog line were kept, this phase's duplicates dropped.
  Difference to the bot run: seeded and repeatable (same seeds = same game, repeat command), runs as a JUnit test in
  CI and nightly; the bot run checks message contents (`MessageChecks`: placeholders, hidden cards), which the fuzz
  bot does not.

- 2026-12-19: Merged as PR 24. CI on `main`: once the known Spotless cache error (re-run), then `FuzzRepeatTest`
  differed. Causes: the bot's *End Turn* (Forge then passes by itself, timing-dependent), Forge's time-limited Flat
  Monte Carlo AI (different random draw counts on the same state under load), and prompt labels that come in no
  fixed order. Fixes: no Cancel at priority prompts, AI profiles without Monte Carlo (owner's choice), repeat test
  compares states, choices and draw counts instead of labels. One more cause found with the transcripts of both
  runs (now always written to `target/fuzz/*-runN.jsonl`): after a click Forge clears the selection before the next
  input exists; the bot took that `selection` message as a new display and clicked the old priority prompt again
  (ignored by the gateway, but it used up a random number of the bot). A `selection` alone no longer counts as a
  display. `FuzzRepeatTest` then passed 3 of 3 times on 2 CPUs (`taskset -c 0,1`).

- 2026-12-20: First nightly run with games (run 50601496229, second attempt, run seed 887203668): 100 games in 62 min,
  6 failed, all gaps of the bot. (1) 3 timeouts: for "Choose X" → *Other…* the bot sent the empty initial text back,
  and Forge asked again, forever; it now sends a number. (2) 3 stalls: the bot clicked a land that was already
  tapped; Forge ignores that, the gateway repeats the same state, and the bot took it for an answer. The same state
  sent again no longer counts. All 6 games now end with gameOver on the owner's machine (same seeds); with the old bot
  two of them, tried as a check, failed there in the same turn as on GitHub. `FuzzRepeatTest` green.
- 2026-12-20: Manual run on main 6f2ed3a (run 50616199670, after the bot fixes): 99 of 100 games green. The one
  timeout (azorius-control vs izzet-control, AI hardest, game seed 139398013, bot seed 474013980) is the known Forge
  2.0.16 bug with the card *Flashback* in the AI's simulation (see phase 042), not ours. Phase done (owner agreed).
- 2026-12-20: Until Forge is updated to a release with the fix (probably 2.0.17), the AI never gets `izzet-control.txt`
  (`NOT_FOR_THE_AI` in `FuzzGame`, owner's decision); the bot still plays it. Other games of a run seed stay the same.
- 2026-12-21: Extended to the features of phases 050, 051 and 053 (thread "Cover new features in fuzzing and scenario
  tests"). `FuzzGame` has three modes: constructed as before; **commander** with 3 or 4 seats, two fuzz bots (the
  second on its own thread) with Forge's commander precons drawn from the game seed, Forge's AI in the other seats; a
  bot that is out while the others play on is done (`out`); own turn limit `fuzz.commanderTurns` (16); **puzzle**: one
  bot, a puzzle drawn from Forge's list with the game seed. A **spectator** (`FuzzSpectator`) watches every game: no
  prompt/buttons/selection/request/tip/error, no hidden card with details, the same gameOver, and every name it sees
  for a hand, library or face-down card (or another face) must have been seen by every bot for that card id (since phase 087 only for
  real ids: a hidden card has another number for each viewer, and the bots and the spectator check that) (public
  zones are not compared: the spectator's snapshot can be a moment newer than a bot's last state; CI once saw an effect
  card created just before the game ended) (with two bots this catches a spectator who sees what
  only seat 0 may see, the seat `SpectatorFeed` reads from); with one bot, a named card in the bot's hand is reported.
  The bots now fail a game on a hidden card with a name or text (`MessageChecks.hiddenCards`). Normal CI: 3 + 1 + 2
  games; nightly 100 + 10 + 30 (inputs `commanderGames`, `puzzleGames`). Only constructed games repeat exactly; a
  Commander repeat command still replayed the failing game below identically (same turn, same 306 decisions).
- 2026-12-21: Run seed 7 (3 constructed, 5 Commander, 25 puzzles) + `FuzzRepeatTest` with the spectator: one stall.
  Commander, 4 seats: seat 0 conceded (turn limit) while Forge waited for its priority; with two players still in,
  Forge's game thread kept waiting for that input for ever (Forge releases inputs only at game over,
  `DrawOfferCoordinator.releaseInputQueues`). The same froze a real game when a player conceded, left or timed out at
  their own prompt. Fix in `Seat.concedeWhenGameWaits`: release the conceding player's inputs
  (`InputQueue.onGameOver(true)`) when the game goes on; regression test
  `ScenarioMultiplayerTest.concedingWhileForgeWaitsForYouLetsTheOthersPlayOn` (failed before). No hidden-information
  finding: spectators and bots saw nothing they must not see in 36 games.
- 2026-12-21: CI on the PR: the spectator cross-check failed once in `PuzzleGameTest` on an effect card (*Keyword
  Effects*) Forge created just before the game ended: the spectator's snapshot is taken a moment after seat 0's
  message, so it can be newer than a bot's last state. Public zones are no longer compared (see above).
- 2026-12-21: Run seed 11 (5 Commander, 20 puzzles) hung for good in the first game's `server.stop`: a Java
  deadlock (jstack). Game thread: sending a state to the spectator holds that connection's lock; the write fails and
  Jetty calls `onClose` on the same thread, which wants the room's lock (`Room.unwatch`). A Jetty thread: a seat's
  connection closed, `Room.detach` holds the room's lock and sends the room view to the same spectator. In a real
  game the same could freeze the game thread when a spectator and a player drop at the same time. Fix:
  `GatewayServer` runs `Session.onClose` on its own thread (`ws-close`), never inside a send. No deterministic test
  (it needs two connections to break in the same millisecond); the seed-11 run is the check.

## Open items
- Two random bots now: `RandomBot`/`BotRunMain` (phase 032, by hand) and `FuzzBot`/`FuzzTest` (CI, nightly). To
  decide with the owner: fold `MessageChecks` into the fuzz test and retire the bot run, or keep both.
- Repeat commands from the nightly job may play differently on another JDK (owner's machine and CI use 17).
- `Distribute` for `assignGenericAmount` does not say that Forge may want at least 1 per target (`least` in
  `RequestMapper.distribute`); the bot gives at least 1 each when it can. Backlog B.
- Nightly job: 100 games took 62 min on GitHub (2026-12-20, incl. 3 timeouts of 4 min each); adjust the count if wanted.
- After the Forge update: check the *Flashback* recursion, then remove `NOT_FOR_THE_AI` in `FuzzGame` (phase 042).
