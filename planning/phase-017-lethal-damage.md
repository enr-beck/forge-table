# Phase 017 – Lethal damage in the damage split dialog

## Scope
Since phase 014 the dialog refuses a wrong split of combat damage, but the player has to work out the right one alone. Now it shows the numbers beforehand.

- **Gateway:** sends the lethal damage per target and a split to start from.
- **Web:** shows "lethal: n" next to each creature and fills the fields in.

Out of scope: other distributions (counters, damage divided by a spell) – Forge supplies no such numbers for them.

## Decisions
- **Number 017:** 015 (draft replay) and 016 (deck editor) are taken by open cloud branches.
- **Suggested split:** the one of the *Auto* button in Forge's desktop dialog (`VAssignCombatDamage.initialAssignDamage`): lethal damage in order, the rest to the last target. Computed in the gateway (`CombatDamageSplit.suggest`); the client only displays it.
- **Protocol:** version 16: `distribute.lethal` and `distribute.suggested`, both null unless it is combat damage. No new hidden information: the numbers belong to creatures in combat, and the refusal text already named them.
- **Version clash:** the branches of phases 015 and 016 also use 16. Whoever merges later takes the next number.

## Work packages
- [x] Protocol: both sides, fixtures, contract test
- [x] Gateway: `CombatDamageSplit.suggest`, `lethalPerTarget` + tests (`CombatDamageSplitTest`, `CombatDamageTest`)
- [x] Web: dialog, texts, tests
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [x] Full gateway suite and web checks locally
- [ ] Playwright smoke test (CI, after the push)

## Status log
- 2026-12-19: Phase created and built. Full gateway suite and web tests green; dialog checked in a browser with fixture messages.

## Open items
- When updating Forge: compare `VAssignCombatDamage.initialAssignDamage` with `CombatDamageSplit.suggest`.
