# Phase 048 – Card overlay on right-click, draw offer, sorting the hand

## Scope
Two backlog items the owner picked (2026-12-20): reading a card properly needed hovering and a steady hand, and Forge's small table actions were missing. "Attack with all" from the same backlog item was already built on main (protocol 39, phase 046), so only draw offers and sorting the hand are left of it.

- **Card overlay:** right-click on a card opens it large until it is closed: image, the card's text as selectable text, keyword explanations.
- **Offer a draw:** Forge's `drawOfferAction` / `IGuiGame.updateDrawOffer`, a header button and a question for the other player.
- **Sort the hand:** Forge's `reorderHand`, by dragging a hand card onto another one.

Out of scope: Forge's current card text (`CardView.getText()`, abilities gained or lost; would need a check for hidden information); the back face of double-faced cards; showing an open draw offer again after a reconnect (the offerer can offer again: Forge then shows the open offer once more).

## Decisions
- **Overlay – where:** everywhere the `Card` component is drawn (table, draft, deck lists, dialogs), since it lives in `CardImagesProvider`; keywords only where the card carries them (the table).
- **Overlay – how to open:** the `contextmenu` event, which also covers the context menu key and the long press of mobile browsers that send it; no own long-press timer. At the table the browser's menu is off everywhere except text fields. Escape, *Close* or a click beside it closes it; the hover preview is off while it is open.
- **Overlay – text:** `CardState.text` (Forge's printed text, already sent), no protocol change.
- **Draw offer – threads:** Forge's `DrawOfferCoordinator` ends the game on the calling thread when everybody has accepted (`Game.setGameOver`), like a concede. So `offerDraw`, `answerDraw` and `reorderHand` run through `InputGate.runWhenGameWaits`, and an agreed draw cancels the open requests as a concede does.
- **Draw offer – UI:** header button *Offer draw*, grey while the own offer is open; the other player gets a modal *Accept draw* / *Keep playing*; a declined own offer gives a notice. Against the AI Forge declines at once (`PlayerControllerAi.acceptsDrawOffer` is always false).
- **Sort the hand – how:** drop a hand card on another hand card: it takes that card's index (Forge's `Zone.reorder`: remove, then insert). Every own hand card can be dragged; one Forge does not offer to play only within the hand. The gateway sends the state itself afterwards (Forge's `updateZoneForView` sends nothing).
- **Protocol:** version 42 (41 is coin flips on main): actions `offerDraw`, `answerDraw`, `reorderHand`; server message `drawOffer`. Only player ids and votes, no card information, so `HiddenInfoTest` is unaffected; `reorderHand` only accepts the player's own hand cards.

## Work packages
- [x] Gateway: `Seat` (draw offer, reorder through the input gate), `JsonGuiRemote` (`updateDrawOffer`) + tests `ScenarioTableActionsTest`, `RoomGameTest.drawOfferDeclinedThenAccepted`
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: overlay (`CardImages.tsx`, `Card.tsx`), draw button and dialog (`App.tsx`, `Overlays.tsx`, reducer), hand sorting (`dragPlay.ts`, `GameTable.tsx`, `PlayerArea.tsx`), texts in `i18n/de.json` and `en.json`
- [x] Playwright smoke test still green (CI)
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [ ] README screenshots: `table-overview.webp` shows the header, which now has *Offer draw*; renew it with `browser-check --images` on the owner's machine (Scryfall is not reachable from the cloud workspace). Overlay and hand sorting are in no picture.

## Status log
- 2026-12-20: Phase created; overlay, draw offer and hand sorting built. Gateway tests green with seeds 202 and random.
- 2026-12-20: PR 57; CI green (all gateway tests, simulator, smoke test). Looked at in the browser: overlay, reorder, draw dialog.
- 2026-12-21: main (coin flips, protocol 41) merged in; renumbered to protocol 42.

## Open items
- Renew `docs/images/table-overview.webp` (header button *Offer draw*).
- Show an open draw offer again after a reconnect, if it ever matters.
