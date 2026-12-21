# Phase 057 – Faster CI

## Scope
The gateway tests take 4–5 minutes of the CI run (about 707 s of test time in 3 JVMs). Six classes need 40 % of it: the
fuzz games and a few tests that play whole games only to reach one board.

- **Fuzz quiet time:** the fuzz bot waits 100 ms of silence before each decision; in CI 50 ms, like `TestClient`.
- **FuzzRepeatTest:** a shorter game than the 16 turns played twice today, still with spells, combat, ability and
  mana choices and an ignored click.
- **Scenarios instead of whole games:** `AutoPassTest`, `AutoPayTest`, `AbilityChoiceTest.clicksWhileTheMenuIsOpenAreDropped`
  start from a fixed board (`Scenario`) instead of playing until the board comes up.
- **AiTipsTest:** fewer prompts and exchange rounds, the same statement.
- **CI cache:** the Forge modules in `~/.m2` are cached by submodule commit, so `build-forge.sh` does not rebuild them.

Out of scope: more JVMs (a 4th brought nothing), splitting jobs.

## Decisions
- **Quiet time:** default of `fuzz.quietMillis` 50 ms; the nightly fuzz run keeps 100 ms (`-Dfuzz.quietMillis=100`)
  so it still plays with the slower rhythm. FuzzRepeatTest checked with several runs before.
- **Protocol:** unchanged.

## Work packages
- [x] Fuzz quiet time 50 ms, nightly run 100 ms
- [x] FuzzRepeatTest: shorter game
- [x] AutoPassTest, AutoPayTest, AbilityChoiceTest on scenarios
- [x] AiTipsTest smaller
- [x] CI: cache Forge modules
- [x] `scripts/check.sh --full`, CI times compared
- [x] `CHANGELOG.md` (build-forge.sh skip, `FT_FORGE_REBUILD`), `docs/development.md`

## Status log
- 2026-12-21: Phase created. Measured (local surefire reports): FuzzTest 154 s, FuzzRepeatTest 130 s, AiTipsTest 59 s,
  AutoPassTest 42 s, AbilityChoiceTest 31 s, AutoPayTest 27 s; CI step "Gateway tests" 239–287 s.

- 2026-12-21: Implemented. Scenarios `auto-pass` (Ornithopter, Shock), `auto-pay` (Mogg War Marshal), `ability-choice`
  (two Forgotten Caves): AutoPassTest 42 → 2 s, AutoPayTest 27 → 2 s alone. AiTipsTest hidden-cards test 10 prompts and
  2 exchange rounds: 41 → 20 s, green with 4 seeds. Fuzz quiet 50 ms: FuzzRepeatTest stayed repeatable (2 runs with the
  old game); the 330-decision game 49 → 30 s. FuzzRepeatTest now game 4 of run seed 1 (esper-bounce vs rakdos-lizards,
  12 turns, 172 decisions): 130 → 42 s, green 3 times. FuzzTest summary lists each game's tally (to pick such games).
  `build-forge.sh` writes a marker with the submodule commit into ~/.m2 and skips the build when it matches (tested with
  a fake mvn); `scripts/build-forge.sh` joins the CI cache key, so the first run builds once more.
  `check.sh full` green: 287 tests in 72 classes, 151 s; test time in all 707 → 518 s.

- 2026-12-21: CI run 50886483973 green; its rerun with the new cache: "Install Forge modules" 17–20 s → 0 s in the
  gateway and e2e jobs (skipped), "Gateway tests" 239–287 s → 192 s, gateway job about 5.5 → 4 min. Less than the
  local test time suggested (−27 %): with 3 JVMs on 4 CPUs the game tests compete for CPU. Phase done.

- 2026-12-21: After the merge: CI step "Slowest gateway tests" (`scripts/slowest-tests.mjs`) prints the slowest classes
  and single tests from the surefire reports, also on failure.
- 2026-12-21: Discarded: fuzz games in two classes (`FuzzTest` constructed, `FuzzCommanderPuzzleTest` Commander and
  puzzles; merged as PR #91 before the measurement was done, reverted). CI "Gateway tests"
  226–234 s against 206 s on main with the same base: two fuzz games at once take CPU from the other tests; FuzzTest
  was no bottleneck of its own, the CPU load on 4 cores is. Only less work helps, not more parallelism.
- 2026-12-21: `ScenarioRemoteTest.unansweredQuestionFallsBack` (25–29 s in CI) is no slow test: 3.5 s locally, its reply
  timeout is 2 s already. Surefire starts the classes in file-system order, and the first test of each JVM pays for
  Forge loading every card script (also `HiddenInfoTest.visibleCardsHaveScryfallImageKeys`, 34–37 s). Backlog: lazy
  card scripts.

## Open items
