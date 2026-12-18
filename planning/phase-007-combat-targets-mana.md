# Phase 007 – Combat, target arrows, mana payment

## Scope
Make what Forge already knows visible at the table, so a game can be played without guessing.

- **Selectable and playable cards:** the client marks the cards (and players) Forge currently accepts a click on, the cards it could play now, and during mana payment the sources the *Auto* button would tap.
- **Target arrows:** from a spell or ability on the stack to its targets; while targeting, from the source to the targets chosen so far.
- **Combat:** arrows attacker → defender (player, planeswalker or battle) and blocker → attacker; attacking/blocking cards marked.
- **Mana payment:** the prompt shows the cost of the spell being paid with mana symbols; mana sources Forge offers are highlighted, auto-tap preview stronger; mana pool and *Auto* keep working as now.
- **Combat damage assignment:** the existing split dialog shows attacker and blockers as cards (power, toughness, damage already marked) instead of a plain list.

Out of scope: card images, timers, more than two players, own rules hints (e.g. "lethal damage" – that would be rules logic in the client).

## Decisions
- **Source of truth is Forge's `IGuiGame.setSelection(Selection)`.** Forge's inputs (`InputPassPriority`, `InputAttack`, `InputBlock`, `InputSelectTargets`, `InputPayMana`, …) report what they accept: `cards` (selectable, with `min`/`max`), `targets` (selectable players / stack items), `chosen` (marked so far, also targets kept while paying), `actionable` (cards with something to do now; in payment mode the usable mana sources; cards the *Auto* button would tap appear twice). The gateway passes this through; the client only displays it.
- **Forge preferences switched on by the gateway:** `UI_SHOW_ACTIONABLE_HIGHLIGHTS` and `UI_SHOW_AUTOTAP_PREVIEW` (both `false` by default in Forge; without them `actionable` stays empty). Set once at Forge start-up; configuration, not rules logic.
- **Combat and stack targets come from Forge's views:** `GameView.getCombat()` (`CombatView`: attackers, defender per attacker, blockers per attacker) and `StackItemView.getTargetCards/getTargetPlayers/getTargetStackItems`.
- **Hidden information:** only ids are added (cards, players, stack items). Ids of hidden cards are already public in the state; no names or texts. `HiddenInfoTest` checks the new fields refer only to ids present in the receiver's state.
- **Protocol version 4** (additive, but clients should know): see below.

## Protocol (version 4)
- `EntityRef.kind` gains `"stack"` (a stack item by its id).
- `GameState.combat: CombatState | null` – `{ attackers: [{ attackerId, defender: EntityRef | null, blockerIds }] }`.
- `StackItemState.targets: EntityRef[]`.
- New server message `selection { cardIds, min, max, targets: EntityRef[], chosen: EntityRef[], actionableIds, autoTapIds }`. Sent on every `setSelection`, again on resume (like `prompt`/`buttons`).

## Work packages
- [x] Protocol v4: TS types, fixtures, Java records, contract test
- [ ] Gateway: `setSelection` → `selection` (kept for resume); combat and stack targets in `ViewProjector`; Forge preferences on
- [ ] Gateway tests: selection arrives in a game (vs AI: priority, attack, payment), combat in state, stack targets; `HiddenInfoTest` extended
- [ ] Web: highlight selectable / actionable / auto-tap / chosen cards and players
- [ ] Web: arrow layer (SVG over the table) for stack targets, targeting in progress, combat
- [ ] Web: cost of the spell being paid in the prompt bar (mana symbols)
- [ ] Web: combat damage dialog with cards
- [ ] Web tests (reducer for `selection`, arrows from state, highlights), i18n de/en
- [ ] Playwright smoke test still green; manual game through the tunnel
- [ ] README (how to play), CHANGELOG, full runs + CI

## Status log
- 2026-12-18: Phase file created. Checked Forge 2.0.16: `Selection` record and `setSelection` in `IGuiGame`/`ProtocolMethod`; `InputPayMana.getActionable` reports mana sources and auto-tap preview; both Forge highlight preferences default to `false`; `CombatView` and `StackItemView` target getters available. No Forge patch needed.
- 2026-12-18: WP "Protocol v4" done. TS: `EntityRef.kind` + `"stack"`, `StackItemState.targets`, `AttackerState`/`CombatState`, `GameState.combat`, server message `selection`; `PROTOCOL_VERSION = 4`; fixtures cover stack targets (card and stack item), combat (defender player and null), selection, and a state with `combat: null`. Java: records `AttackerState`, `CombatState`, `ServerMessage.Selection`, `EntityRef.stack()`, `ProtocolVersion.VALUE = 4`. `ViewProjector` sends `combat: null` and empty `targets` for now (TODOs, filled in the next WP). Web reducer has a no-op `case "selection"` until the highlight WP. Checks: `mvn -q clean test` 28/28, `npm run typecheck`, `npm test` (protocol 5, web 69) green.
- Note for the next WP: `ServerMessage.Selection` has the same simple name as Forge's `forge.gamemodes.match.Selection`; in `JsonGuiRemote` import Forge's and write `ServerMessage.Selection` qualified.
