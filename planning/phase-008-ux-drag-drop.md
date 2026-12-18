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
- **Drag to target:** the client remembers the drop target; when Forge then asks for a target and offers that card/player as selectable, the client sends it. If Forge does not offer it (or asks for something else), the normal prompt is shown. To be verified in the implementation that this is a plain translation and needs no gateway logic.
- **Protocol:** version 5: `ChooseRequest.sourceId` (card the ability choice is about; same name as `DistributeRequest.sourceId`). Yield/stop actions still to come (then version 6). Both sides + contract test, `HiddenInfoTest`.
- **Ability choice at the card:** the gateway sets `sourceId` only for Forge's `getAbilityToPlay` and only if `mayView` allows the card (`ViewProjector.visibleCardId`). The client shows a menu above the card when the request has `sourceId`, `max 1` and the card is on screen; otherwise the usual modal.

## Work packages
- [x] Web: drag & drop hand → battlefield (`selectCard`), drop zones from `actionable`, snap back otherwise; tests
- [x] Gateway + protocol: source card for ability/mode choices + JUnit test (`AbilityChoiceTest`)
- [x] Web: choice menu next to the card for those choices; tests
- [ ] Gateway: translate yield/stop actions to Forge's `YieldController` / `isUiSetToSkipPhase`, send current yield state + JUnit test
- [ ] Protocol: new actions/state in `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [ ] Web: auto-pass buttons and phase stops (phase bar), yield state shown
- [ ] Web: auto-pay while paying mana – Forge already offers an *Auto* prompt button (see learnings, "Forge race with instant clicks"); only make it more prominent if needed
- [ ] Web: drag spell onto target card/player; tests
- [ ] Texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [ ] Playwright smoke test still green
- [ ] Version, `CHANGELOG.md`, README (how to play: drag & drop, auto-pass)

## Status log
- 2026-12-18: Phase created. Forge hooks found by grep: `AbstractGuiGame.applyYieldUpdate(YieldUpdate)` (`ClearMarker`, `StackYield`, `SetAutoPassUntilEndOfTurn`, `SetMarker`), `IGuiGame.isUiSetToSkipPhase`.
- 2026-12-18: **Drag & drop hand → battlefield.** Native HTML5 drag & drop (mouse only, matches "desktop only"; no library). `Card` got an optional `drag` prop (`draggable`, sets `text/plain` for Firefox); `PlayerArea` makes own hand cards with mark `actionable` draggable and the own battlefield a drop zone while dragging (`battlefield--drop-target`, hover `battlefield--drop-hover`, new theme colour `--color-drop-hover`). Drop = `selectCard`, same as a click; drag ending elsewhere sends nothing. Three new GameTable tests (drop sends, drag end sends nothing, non-actionable not draggable / opponent field no drop zone). Web GameTable 13/13, typecheck clean. Not yet checked in a real browser.
- 2026-12-18: **Ability choice at the card.** Forge asks via `IGuiGame.getAbilityToPlay(hostCard, abilities, …)` (from `InputPassPriority.onCardSelected`); the gateway already mapped it to `choose` (min 0, max 1, options with ref = host card). New: `ChooseRequest.sourceId` (protocol 4 → 5), filled only there and only for visible cards. Web: `CardChoiceMenu` (menu above the card, Forge's options, *Cancel* and Escape when min 0, error line), `RequestDialog` looks the card up in a layout effect after the table is in the DOM (looking it up during render missed it on the first render). New `AbilityChoiceTest` (vs AI, deck of 60 Forgotten Cave: from the second own turn a Cave click offers *Play land* and *Cycling*; writes `target/ability-choice-transcript.jsonl`). First try with 40 Mountain + 20 Cave never asked: the bot always played a Mountain first, so only cycling was left and Forge does not ask for one option. Gateway: `AbilityChoiceTest`, `ProtocolContractTest`, `HiddenInfoTest` green; web + protocol 102/102, typecheck clean.

## Open items
- Browser check of the menu: while it is open there is no backdrop, so the table stays clickable – check that a click elsewhere while Forge waits for the choice does no harm (Forge blocks in `getAbilityToPlay`).
- Which yield/stop options are worth showing without cluttering the table?
- After this phase: manual game through the tunnel with friends (moved from phase 007).
