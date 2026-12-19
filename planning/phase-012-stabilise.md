# Phase 012 – Stabilise for release 0.1.0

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
- **Branch:** `phase-012-stabilise` with a PR against `main`; merged by the owner.
- **Protocol:** unchanged (version 14).

## Work packages
- [ ] Phase 008 closed
- [ ] ESLint, Prettier, `.editorconfig`, CI step; reformat in its own commit, listed in `.git-blame-ignore-revs`
- [ ] Java formatter: decision
- [ ] Flaky `SelectionCombatTest` seed and hanging CI run: cause found and fixed
- [ ] Face-down cards clickable + test
- [ ] Readable counter names + test
- [ ] Changelog, versions, README

## Status log
- 2026-12-19: Phase created.

## Open items
