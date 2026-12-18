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
- [x] Gateway: `setSelection` → `selection` (kept for resume); combat and stack targets in `ViewProjector`; Forge preferences on
- [x] Gateway tests: selection arrives in a game (vs AI: priority, attack, payment), combat in state, stack targets; `HiddenInfoTest` extended
- [x] Web: highlight selectable / actionable / auto-tap / chosen cards and players
- [x] Web: arrow layer (SVG over the table) for stack targets, targeting in progress, combat
- [x] Web: cost of the spell being paid in the prompt bar (mana symbols)
- [x] Web: combat damage dialog with cards
- [x] Web tests (reducer for `selection`, arrows from state, highlights), i18n de/en
- [ ] Playwright smoke test still green; manual game through the tunnel
- [ ] README (how to play), CHANGELOG, full runs + CI

## Status log
- 2026-12-18: Phase file created. Checked Forge 2.0.16: `Selection` record and `setSelection` in `IGuiGame`/`ProtocolMethod`; `InputPayMana.getActionable` reports mana sources and auto-tap preview; both Forge highlight preferences default to `false`; `CombatView` and `StackItemView` target getters available. No Forge patch needed.
- 2026-12-18: WP "Protocol v4" done. TS: `EntityRef.kind` + `"stack"`, `StackItemState.targets`, `AttackerState`/`CombatState`, `GameState.combat`, server message `selection`; `PROTOCOL_VERSION = 4`; fixtures cover stack targets (card and stack item), combat (defender player and null), selection, and a state with `combat: null`. Java: records `AttackerState`, `CombatState`, `ServerMessage.Selection`, `EntityRef.stack()`, `ProtocolVersion.VALUE = 4`. `ViewProjector` sends `combat: null` and empty `targets` for now (TODOs, filled in the next WP). Web reducer has a no-op `case "selection"` until the highlight WP. Checks: `mvn -q clean test` 28/28, `npm run typecheck`, `npm test` (protocol 5, web 69) green.
- Note for the next WP: `ServerMessage.Selection` has the same simple name as Forge's `forge.gamemodes.match.Selection`; in `JsonGuiRemote` import Forge's and write `ServerMessage.Selection` qualified.
- 2026-12-18: WPs "Gateway" and "Gateway tests" done. `ViewProjector.selection/combat/stackTargets`; `JsonGuiRemote` forwards `setSelection`; `Seat` keeps the last selection and resends it on resume (after prompt/buttons); `ForgeBootstrap` switches on both highlight preferences (in memory, not saved). Hidden info: card ids go out only for public zones, the stack and hand cards Forge lets the player see (`ViewProjector.listed`, same rule as the state). New `SelectionCombatTest` on two recorded games: the passive bot (priority, AI attacks) and a new **active bot** (`TestClient.playCards`: plays cards Forge marks actionable, targets the opponent, pays with Auto, attacks). Checks: selection with actionable cards, auto-tap preview, own and AI attacks in `combat`, ids in selection/combat/stack targets all present in the receiver's state; `HiddenInfoTest.assertFilteredFor` also on the active game. `mvn -q clean test` 33/33 (both games ~36 s).
- Two gateway bugs found by the active bot (existing since phase 004, fixed): (1) `getAbilityToPlay` with a single ability asked the player – Forge calls it for every click and again for every spell (`PlaySpellAbility.chooseOptionalAdditionalCosts`), so each land needed one and each spell two needless dialogs. Now answered at once, like Forge's desktop GUI (`CMatchUI.getAbilityToPlay` without mouse event). (2) `getChoices(msg, -1, -1, items)` is Forge's `reveal()` (nothing to choose); the gateway sent min/max -1, no reply was valid and the game hung until the reply timeout. Now sent as min 0 / max 0.
- What Forge actually sends (for the web WPs): during priority `actionableIds` = playable cards (lands, spells; first card wins on a click). Targeting (`InputSelectTargets`): `cardIds` = targetable cards, `targets` = targetable players/stack items, min/max = target count. Payment (`InputPayMana`): `actionableIds` = usable mana sources, `autoTapIds` = what Auto would tap. **Declare attackers (`InputAttack`): possible attackers come as `actionableIds` (not `cardIds`), the defender being attacked as `chosen`.** Discard at cleanup: `cardIds` = hand, min = max = count. Order: for priority `selection` comes before prompt/buttons; for targeting, payment and attacks the buttons come first.
- Open for the web WPs: the choose dialog for a reveal (min 0 / max 0) shows "0 of 0–0"; should read like "look at these cards" with only OK.
- 2026-12-18: Gateway committed (`a957951`, `4fca125`: stall limit 5 s after measuring max ~1.5 s normal silence; active bot waits 50 ms of quiet because instant clicks race Forge's input display – Forge's own server has the same threading, see learnings).
- **Decision:** protocol v4 gains client action `selectStackItem { stackId }` (additive, v4 not released yet). Forge offers stack items as targets (`selection.targets` kind "stack"); abilities on the stack can only be picked through `IGameController.selectStackItem`. Gateway: `ViewProjector.findStackItem`, `Seat` → `unknown_stack_item` error; fixture + contract test; the active test game checks the refusal of an unknown id (`SelectionCombatTest.unknownStackItemIsRefused`). `mvn -q clean test` 34/34.
- 2026-12-18: Web WPs done, **not committed yet** (working tree): reducer stores `selection` (cleared on gameOver); `game/marks.ts` (card marks chosen > autoTap > selectable > actionable; player/stack marks; combat roles), `game/arrows.ts` (stack targets, attack, block, targeting from prompt.cardId to chosen); `components/ArrowLayer.tsx` (SVG over `.table`, endpoints via `data-ref="card:12"` etc.; the table element is passed via callback ref in state because a child's layout effect runs before the parent's ref is attached); Card/PlayerArea/StackView marks + `data-mark`, attacking/blocking badges, closed zone toggles marked; stack items offered as targets send `selectStackItem`; `ManaText` draws `{1}{R}` in the prompt bar as mana symbols; reveal dialog (choose max 0: list + OK, replies []); distribute dialog shows the source card. Colours in theme.css, texts de/en. `npm run typecheck` clean, web tests 88/88.
- **Next steps:** (1) the visual check ran green in a real browser (58 s; every moment reached: payment, targeting, attack, block, stack target), screenshots not yet looked at: C:/Users/User/AppData/Local/Temp/claude/s/413463664653/scratchpad/shots/*.png (scratchpad, may be gone – then rerun). Look at them, then delete `apps/web/e2e/tmp-visual.spec.ts` (temporary visual check vs AI, never commit; screenshots went to the session scratchpad) – or run it once more and look at the screenshots: `cd apps/web && SHOT_DIR=<dir> npx playwright test e2e/tmp-visual.spec.ts`; (2) commit the web WPs; (3) remaining WPs: Playwright smoke test, manual game through the tunnel, README (how to play: colours of marks and arrows), CHANGELOG (protocol v4, the two gateway fixes), full runs + CI (ask before pushing to main).

