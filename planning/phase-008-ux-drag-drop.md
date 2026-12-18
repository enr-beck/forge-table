# Phase 008 – UX: drag & drop and fewer prompts

## Scope
Playing works today, but by clicking and through dialogs that feel like Forge's desktop client. Goal of the project is a friendlier table: cards are dragged onto the battlefield, and convenience prompts (priority passing, mana payment) are handled by Forge's own automation instead of asking every time.

- **Drag & drop to play:** drag a hand card onto the battlefield = `selectCard` (same as a click). Only cards Forge marks `actionable` are draggable; dropping elsewhere snaps back and sends nothing.
- **Choice menu at the card:** when Forge asks which ability/mode to use (MDFC, adventure, alternative costs, several activated abilities), show Forge's options as a small menu next to the card instead of a centred dialog.
- **Auto-pass and stops:** expose Forge's `YieldController` (pass until end of turn, until the stack is empty, until a phase marker, auto-yield for repeating triggers) and phase stops (`IGuiGame.isUiSetToSkipPhase`) in the UI.
- **Auto-pay mana:** one-click automatic payment via Forge's auto-pay while paying a cost.
- **Drag to target:** drop a spell onto a card or player to pick it as target.

Out of scope: touch/mobile (see Decisions), card images, own shortcuts or "smart" defaults that Forge does not offer.

## Decisions
- **Desktop only:** the client is optimised for desktop browsers with a mouse. A mobile layout would need its own design (two battlefields, hand and stack on a small screen) and is not planned. Click keeps working everywhere as the fallback for every drag.
- **No rules in the client:** drag & drop is only a gesture for messages that already exist. What is draggable and what is a valid drop target comes from Forge's `actionable`/`selectable` marks, never from the client.
- **Drag to target:** the client remembers the drop target; when Forge then asks for a target and offers that card/player as selectable, the client sends it. If Forge does not offer it (or asks for something else), the normal prompt is shown. Client only, no gateway change: the first selection that offers any cards or players decides (send the target if offered, else forget it); selections with nothing to pick (priority, mana payment) keep it waiting, at most 10 s. Forge asks for targets before mana payment.
- **Protocol:** version 5: `ChooseRequest.sourceId` (card the ability choice is about; same name as `DistributeRequest.sourceId`). Version 6: client actions `setPhaseStops { ownTurn, opponentTurn }` (phases where Forge stops with an empty stack) and `passUntilEndOfTurn`; new `PHASES` list (Forge `PhaseType` names). Both sides + contract test, `HiddenInfoTest`.
- **Ability choice at the card:** the gateway sets `sourceId` only for Forge's `getAbilityToPlay` and only if `mayView` allows the card (`ViewProjector.visibleCardId`). The client shows a menu above the card when the request has `sourceId`, `max 1` and the card is on screen; otherwise the usual modal.
- **Phase stops:** Forge (via `ProtocolGuiGame`, `isRemoteClient` = true) reads stops from its `YieldController`, set by `YieldUpdate.SkipPhase`. Before this phase nobody set any, so Forge stopped in every phase. The gateway now sends one `SkipPhase` per phase and player via `IGameController.sendYieldUpdate` (plain translation in `Seat.setPhaseStops`). Skipped phases do not skip declaring attackers/blockers or targets (`PlayerControllerHuman.declareAttackers` only honours user yields such as "end of turn").
- **Default stops (owner, 2026-12-18):** own main phases only, nothing in the opponent's turn. Stored in the browser (`localStorage`), sent when the table opens and on every change; no server state.
- **Pass until end of turn:** own button in the prompt bar → `YieldUpdate.SetAutoPassUntilEndOfTurn`. Forge's own *End Turn* (Cancel when nothing to undo) stays as it is.

## Work packages
- [x] Web: drag & drop hand → battlefield (`selectCard`), drop zones from `actionable`, snap back otherwise; tests
- [x] Gateway + protocol: source card for ability/mode choices + JUnit test (`AbilityChoiceTest`)
- [x] Web: choice menu next to the card for those choices; tests
- [x] Gateway: translate stop/pass actions to Forge's `YieldUpdate`s + JUnit test (`PhaseStopsTest`); yield state shown by Forge's own prompt text and buttons (*Yielding until …*), no extra message
- [x] Protocol: new actions in `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: phase stop panel in the side bar, *Pass until end of turn* button
- [ ] Web: auto-pay while paying mana – Forge already offers an *Auto* prompt button (see learnings, "Forge race with instant clicks"); only make it more prominent if needed
- [x] Web: drag spell onto target card/player; tests
- [x] Texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [ ] Playwright smoke test still green
- [x] Version (stays 0.1.0, unreleased), `CHANGELOG.md`, README (how to play: drag & drop, menu at the card, stops, pass until end of turn)

## Status log
- 2026-12-18: Phase created. Forge hooks found by grep: `AbstractGuiGame.applyYieldUpdate(YieldUpdate)` (`ClearMarker`, `StackYield`, `SetAutoPassUntilEndOfTurn`, `SetMarker`), `IGuiGame.isUiSetToSkipPhase`.
- 2026-12-18: **Drag & drop hand → battlefield.** Native HTML5 drag & drop (mouse only, matches "desktop only"; no library). `Card` got an optional `drag` prop (`draggable`, sets `text/plain` for Firefox); `PlayerArea` makes own hand cards with mark `actionable` draggable and the own battlefield a drop zone while dragging (`battlefield--drop-target`, hover `battlefield--drop-hover`, new theme colour `--color-drop-hover`). Drop = `selectCard`, same as a click; drag ending elsewhere sends nothing. Three new GameTable tests (drop sends, drag end sends nothing, non-actionable not draggable / opponent field no drop zone). Web GameTable 13/13, typecheck clean. Not yet checked in a real browser.
- 2026-12-18: **Ability choice at the card.** Forge asks via `IGuiGame.getAbilityToPlay(hostCard, abilities, …)` (from `InputPassPriority.onCardSelected`); the gateway already mapped it to `choose` (min 0, max 1, options with ref = host card). New: `ChooseRequest.sourceId` (protocol 4 → 5), filled only there and only for visible cards. Web: `CardChoiceMenu` (menu above the card, Forge's options, *Cancel* and Escape when min 0, error line), `RequestDialog` looks the card up in a layout effect after the table is in the DOM (looking it up during render missed it on the first render). New `AbilityChoiceTest` (vs AI, deck of 60 Forgotten Cave: from the second own turn a Cave click offers *Play land* and *Cycling*; writes `target/ability-choice-transcript.jsonl`). First try with 40 Mountain + 20 Cave never asked: the bot always played a Mountain first, so only cycling was left and Forge does not ask for one option. Gateway: `AbilityChoiceTest`, `ProtocolContractTest`, `HiddenInfoTest` green; web + protocol 102/102, typecheck clean.
- 2026-12-18: **Phase stops and pass until end of turn.** Found: the gateway never set Forge's skip-phase state, so Forge stopped in every phase (up to 13 OK clicks per turn). Protocol 5 → 6 (`setPhaseStops`, `passUntilEndOfTurn`, `PHASES`). Gateway: `Seat` → `IGameController.sendYieldUpdate` (`SkipPhase` per phase and player, `SetAutoPassUntilEndOfTurn`); unknown phase → `invalid_phase`. Web: `game/phaseStops.ts` (default, storage, toggle), `PhaseStopsPanel` (side bar, current phase and whose turn highlighted), pass button in `PromptBar`. New `PhaseStopsTest` (vs AI, transcripts `target/phase-stops-*-transcript.jsonl`): with stops in own main phases, from turn 3 Forge stopped only in own *Main phase* with empty stack and in the AI's turn only with something on the stack; after `passUntilEndOfTurn` no further stop in that turn. `TestClient.holdAtPrompt` added (switches autoPlay off at a matching prompt, so a test can act there before the bot clicks OK). Gateway: `PhaseStopsTest`, `ProtocolContractTest`, `HiddenInfoTest` green; web 104/104, typecheck clean; Playwright smoke test green.
- 2026-12-18: **Drag to target.** Drag state moved from `PlayerArea` to `GameTable` (`DragPlay` in `game/dragPlay.ts`), so cards and avatars on both halves are drop targets; new hook `components/useDropZone.ts` (innermost target wins, hover class `card--drop-hover` / `avatar--drop-hover`). Dropping on a card/player sends `selectCard` for the spell and keeps a `PendingTarget`; `resolvePendingTarget` (pure, unit-tested) decides on each new Forge selection. Tests: `dragPlay.test.ts` (waits on priority/payment, sends card/player, forgets otherwise or after 10 s), GameTable (bolt on bears → `selectCard 101` then `selectCard 203`; bolt on AI avatar → `selectPlayer 2`). Web 109/109, typecheck clean. No protocol change. Not yet tried in a real browser against Forge.
- 2026-12-18: Side task (web only, no protocol change): sample deck dropdown on the start page for the player and the AI deck, fed by `import.meta.glob` over `decks/*.txt` (`apps/web/src/decks/sampleDecks.ts` + Vitest test). Backlog item *Deck management* stays open (saving own decks).
- 2026-12-18: **Docs.** CHANGELOG (Added: drag & drop, menu at the card, stops, pass button, protocol 6, new gateway tests; Fixed: Forge stopped in every phase), README *How to play*. Version stays 0.1.0 (nothing released yet).

## Open items
- Browser check of the menu: while it is open there is no backdrop, so the table stays clickable – check that a click elsewhere while Forge waits for the choice does no harm (Forge blocks in `getAbilityToPlay`).
- *Pass until the stack is empty* (`YieldUpdate.StackYield`) and per-card auto-yield: not built; add only if missed in play.
- First upkeep of the game can still stop: the stops arrive with the first state, Forge may already sit in that phase.
- Browser check of drag to target with real spells (Shock on a creature, on a player; a spell with two targets; a spell without targets dropped on a card = just cast).
- After this phase: manual game through the tunnel with friends (moved from phase 007).
