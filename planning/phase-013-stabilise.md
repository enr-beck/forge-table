# Phase 013 – Stabilise for release 0.1.0

## Scope
Everything planned for a first release is built, but nothing checks code style, one gateway test fails with some shuffles and the release documents are not in order. This phase cleans up before 0.1.0 is tagged.

- **Close phase 008:** open items to the backlog, status done.
- **Linting and formatting (web + protocol):** ESLint, Prettier, `.editorconfig`, checked in CI.
- **Java formatter (gateway):** decide whether and how.
- **Flaky tests:** cause of the failing seed in `SelectionCombatTest` and of the CI run that hung.
- **Backlog B bugs:** face-down cards clickable, readable counter names, other small ones that fit.
- **Release prep:** changelog, version numbers, README. No tag and no GitHub release (the owner does that after merging).

Out of scope: new features, larger backlog items.

## Decisions
- **Branch:** `phase-012-stabilise` (the number was taken by the sealed phase in the meantime) with a PR against `main`; merged by the owner.
- **Protocol:** unchanged by this phase.
- **ESLint:** `typescript-eslint` strict with type information plus `react-hooks`. Three rules are loosened, one is off in tests and one for a single file, each with its reason in `eslint.config.mjs`. TypeScript 6 is installed for the linter only (learnings, "typescript-eslint and TypeScript 7").
- **Prettier:** defaults with 120 columns, for `apps/web`, `packages/protocol` and the root config files. Not for Markdown, CI files and the generated protocol fixtures.
- **Java formatter** (approved by the owner): Spotless with palantir-java-format, because it is closest to our style (4 spaces, 120 columns). Works with JDK 17 and with only `repo1.maven.org` reachable, as in the cloud workspace. Not tied to the Maven build: formatting is a separate command and a CI step, so compiling and testing never fail over layout.
- **Fixed seed for game tests** instead of a random one: the failures came from the draw, not from the gateway (learnings). `-Dtest.seed=random` stays for trying other shuffles.
- **Face-down cards:** a click is passed on for every card whose id is part of the player's state anyway; only the face stays hidden. Forge decides what the click means.
- **Counter names:** shown as Forge sends them, common ones translated (`counter.*`, optional keys).

## Work packages
- [x] Phase 008 closed
- [x] ESLint, Prettier, `.editorconfig`, CI step; reformat in its own commit, listed in `.git-blame-ignore-revs`
- [x] Java formatter: decision
- [x] Flaky `SelectionCombatTest` seed and hanging CI run: cause found and fixed
- [x] Face-down cards clickable + test
- [x] Readable counter names + test
- [x] Changelog, versions, README

## Status log
- 2026-12-19: Phase created. Phase 008 closed, its open items moved to the backlog.
- 2026-12-19: **Lint and format.** Reformat in its own commit, listed in `.git-blame-ignore-revs`. Findings fixed, mainly callbacks kept in refs written while rendering (now `useEffectEvent`) and unneeded effects; no rule findings left. CI job `web` runs `format:check` and `lint`.
- 2026-12-19: **Flaky tests.** Ten full gateway runs with ten seeds: one failure (`BlockTest`, seed 202), same cause as the known seed 617537993: the bot never draws what the test needs. Default seed 101: two full runs green, one of them with 2 CPUs. The hung CI run could not be reproduced (8 runs of that commit); safety nets added. Details in learnings.
- 2026-12-19: **Backlog B.** `FaceDownTest` (morph as a target; foretold card in exile, failed before with `unknown_card`), `CounterNamesTest`, `DistributeTest` ("at least one each" was dropped by the gateway); web tests for both clicks and the counter names.
- 2026-12-19: **Release prep.** Changelog in one section `[0.1.0]`, README, test that all version numbers match (`release-version.test.ts`; the User-Agent takes its version from `pom.xml`).
- 2026-12-19: **CI green** (run 50425637739): gateway tests 1:57, lint 11 s, format check 1 s, smoke test 26 s. Phase done; PR open, not merged.
- 2026-12-19: `main` merged in (names for the AI opponent); two text conflicts in the docs.
- 2026-12-19: `main` merged in again (sealed, best of three, protocol 15); this phase renumbered from 012 to 013. **Java formatter** added: 89 files reformatted in one commit of their own, also listed in `.git-blame-ignore-revs`.
- 2026-12-19 (after release 0.1.0, branch `fix-flaky-tests`): **Game tests independent of the shuffle.** 15 full runs with other seeds: 6 failed, all for lack of cards, none for the gateway: `SelectionCombatTest.activeBotAttacks` (seeds 617537993, 77: no creature drawn), `CombatDamageTest` (202, 44: the defender lacked a second land and died before it could block), `FaceDownTest` (631278847, 88: Alex, short of lands, discarded a copy of the face-down card, so its name was public). Fixed in the tests: the active vs-AI bot plays `30 Mountain / 30 Raging Goblin`, the trample attacker waits for an untapped blocker and the check counts unblocked attackers, and in `FaceDownTest` Sam plays only lands (with seed 6 it had cast all its Shocks before the morph came) and the name is allowed only for face-up copies in public zones. A second round of 12 full runs (the six bad seeds, 5–8, two random) failed only with seed 6, before that last fix; `FaceDownTest` then passed with seeds 6, 88, 631278847, 101 and 3. CI run 50439361492 green in 4 attempts (gateway tests 1:34 to 1:48). The fixed seed stays as a default; `-Dtest.seed=random` should now pass too. No hung CI run since the safety nets; no new finding about the old one.
- 2026-12-19 (same branch, after merging `main`): the new `AutoYieldTest` failed with seeds 6, 44 and 88: the bot never blocks, and the default AI killed it in turn 10 before Soul Warden triggered twice. Its AI now has only lands. **A hang cause found:** with seed 6 the test sat silently for 240 s: the thread that plays the bot had stopped on a stall, and `waitForHold` kept waiting for a hold nobody could reach. It now fails at once with the bot's own error (about 30 s instead of 240 s).
- 2026-12-19: Full runs after the merge found two timing problems, not seed ones. `AutoYieldTest`: Forge could pass for the yielded trigger and ask again before the test switched the bot back on, so nobody answered (new `TestClient.resume()`). `BestOfThreeTest` (once, seed 44): game 2 ended (`GameEventGameFinished` in the log, `gameOver: true` in the state) but no `gameOver` message came. Likely cause, not proven: `JsonGuiRemote` kept a flag plus the current game, and a late update of game 1 on Forge's event thread could set the flag after game 2 had reset it. Now one `AtomicReference` to the game whose `gameOver` was sent; changelog under *Fixed*. Not reproduced in 4 single runs of that test with seed 44. Learnings: `learnings/gateway-tests.md`.

## Open items
- Owner: merge the PR, set the release date in `CHANGELOG.md`, tag (commands in the PR).
- Trample and multiple blockers: Forge does not check the damage split → phase 014.
