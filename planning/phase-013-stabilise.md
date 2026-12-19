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
- **Java formatter: proposed, not switched on.** Tried: Spotless 3.12.0 with palantir-java-format 2.103.0 (4 spaces, 120 columns, closest to our style). It works with JDK 17 and with only `repo1.maven.org` reachable, as in the cloud workspace, and takes about 12 s the first time. It would rewrite 79 of 92 files (+1233/−783 lines), so it should be the owner's choice and a commit of its own. Until then `.editorconfig` covers the basics. To switch it on, add to `<plugins>` in `apps/gateway/pom.xml`, run `cd apps/gateway && mvn -q spotless:apply` once, and add a CI step `mvn -q -B spotless:check`:
  ```xml
  <plugin>
      <groupId>com.diffplug.spotless</groupId>
      <artifactId>spotless-maven-plugin</artifactId>
      <version>3.12.0</version>
      <configuration>
          <java><palantirJavaFormat><version>2.103.0</version></palantirJavaFormat></java>
      </configuration>
  </plugin>
  ```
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

## Open items
- Owner: merge the PR, set the release date in `CHANGELOG.md`, tag (commands in the PR).
- Owner: Java formatter yes or no (*Decisions*).
- Trample and multiple blockers: Forge does not check the damage split (backlog B).
