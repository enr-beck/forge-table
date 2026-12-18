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
- **Protocol:** version N+1, expected new client actions for yield/stops (e.g. pass until end of turn, set phase stop) and possibly the source card of an ability choice for the menu at the card. Both sides + contract test, `HiddenInfoTest`.

## Work packages
- [x] Web: drag & drop hand → battlefield (`selectCard`), drop zones from `actionable`, snap back otherwise; tests
- [ ] Gateway + protocol: source card for ability/mode choices (if not already available) + JUnit test
- [ ] Web: choice menu next to the card for those choices; tests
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

## Open items
- How does Forge ask for the ability choice today (which `IGuiGame` call), and does the request carry the source card?
- Which yield/stop options are worth showing without cluttering the table?
- After this phase: manual game through the tunnel with friends (moved from phase 007).
