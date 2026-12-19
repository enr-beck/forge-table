# Phase 014 – Combat damage split

## Scope
With trample or several blockers a player could split the damage in a way the rules do not allow, e.g. all of it to the player although the blocker got none. Forge's engine takes any split; the check sits in its desktop dialog, which the gateway replaces.

- **Gateway:** refuse a split Forge's own dialog would not allow, and say which creature needs how much.

Out of scope: showing the needed damage in the dialog beforehand (needs a protocol change, backlog B).

## Decisions
- **Where the check sits:** in the gateway (`CombatDamageSplit`), as a copy of the check in Forge's `VAssignCombatDamage` and nothing more. This is an exception to "no own validation of moves" (CLAUDE.md §1): the alternatives were a Forge patch or illegal moves. All numbers come from Forge (lethal damage, loyalty, trample, deathtouch, order of the blockers), so effects that change lethal damage are covered.
- **Who is a target:** the defending player or planeswalker only if the attacker has trample or may divide its damage freely. Until now it was always offered, also to an attacker without trample and two blockers.
- **No answer** (time limit, conceded, room closed): everything goes to the first blocker, which is always allowed. Before, Forge got "nothing", which it reads as "ask me again later".
- **Protocol:** unchanged (version 15). The refusal uses the existing `invalid_reply`; the dialog stays open and shows the reason.
- **Branch:** `phase-014-combat-damage`, on top of `phase-012-stabilise` (PR #5).

## Work packages
- [x] Gateway: `CombatDamageSplit`, used in `RequestMapper`
- [x] Tests: `CombatDamageSplitTest` (the rules of the dialog), `CombatDamageTest` (a real game with a blocked trampler)
- [x] `CHANGELOG.md`, README, backlog

## Status log
- 2026-12-19: Phase created and built. `CombatDamageTest` fails without the check and passes with it.

## Open items
- When updating Forge: compare `VAssignCombatDamage.checkDamageQueue` and `getDamageToKill` with `CombatDamageSplit`.
