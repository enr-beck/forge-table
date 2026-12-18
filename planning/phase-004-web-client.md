# Phase 004 – Web client (minimal React table)

## Scope
A human plays a whole game against the Forge AI in the browser (`apps/web`) through the gateway, without the test console.

- Start page: name, deck as text list (prefilled with `decks/red-aggro.txt`), optional AI deck, button "Play vs AI" → `startVsAi`.
- WebSocket connection to the gateway (`/ws`), URL from the Vite variable `VITE_GATEWAY_URL` (default `ws://localhost:8080/ws`), ping every 15 s, visible connection status, `error` messages shown as notices.
- Table from the latest `state`: opponent on top, me at the bottom (life, poison, hand/library size, battlefield, graveyard and exile as expandable counters, my hand), stack in the middle, turn/phase/active player, tapped/damage/counters/summoning sickness, mana pool (click → `useMana`).
- Text cards (name, cost, type, text, P/T); hidden cards as card backs. Card component prepared for images later.
- Prompt bar (`prompt` + `buttons`) → `ok`/`cancel`; clicks on cards/players → `selectCard`/`selectPlayer`.
- Dialogs for every request kind; `requestCancelled` closes, `invalid_reply` keeps the dialog open with a hint.
- `gameOver` screen with "New game"; undo; concede with confirmation.
- Language switch (de/en, default from the browser).

Out of scope: card images (Scryfall), mobile layout, Playwright (phase 005), rooms/reconnect (phase 005).

## Decisions
- **No gateway or protocol change needed.** Everything the client needs is in protocol version 2. Stack items are clicked via their `sourceCardId` (the gateway's `findVisibleCard` already resolves stack sources). `PROTOCOL_VERSION` stays 2.
- **"New game" = new WebSocket connection.** The gateway allows one game per connection (`already_started`), and closing a connection concedes a running game. The client closes the socket and opens a fresh one; no gateway change.
- **State = pure reducer** (`apps/web/src/game/reducer.ts`) over server messages plus a few local events (connection status, reply sent, notice dismissed, reset). No state library.
- **Reply lifecycle:** the protocol has no "reply accepted" message. Sending a reply marks the open request as `submitted` (dialog hidden). An `error` with code `invalid_reply` while a request is submitted reopens the dialog with the error text; a new `request` or a matching `requestCancelled` replaces/clears it.
- **WebSocket hook** (`useGateway`) owns the socket: connects on mount, retries with backoff (1 s … 10 s) while closed, pings every 15 s (`VITE_PING_INTERVAL_MS` can override), takes a socket factory so tests can inject a fake.
- **Nothing derived about legality.** Every battlefield card (both players), every own hand card, every stack item with a source card and both player avatars send their click; Forge decides. Opponent hand cards are card backs and not clickable (the gateway could not resolve them anyway).
- **Forge strings without card logic:** a mana cost of `"no cost"` (lands) is shown as no cost; an empty `loyalty` string is not shown; mana symbols `{R}` are only styled text; phase names (`MAIN1`, …) have UI translations with the raw name as fallback; counter names are shown as Forge sends them.
- **Images later:** `Card` draws frame, tapped rotation, overlays (damage, counters, sickness) and click handling; the face is chosen by `cardImageUrl(card)` (returns `null` for now → `TextCardFace`). Phase 006 only implements that function plus an `ImageCardFace`.
- **Layout:** CSS grid, desktop first (≥ 1280 px). Colours only via `theme.css`.

## Work packages
- [x] Phase file, plan.md, CLAUDE.md push exception for `phase-004`
- [x] Reducer + tests (every ServerMessage type)
- [x] `useGateway` hook (connect, backoff, ping)
- [x] Start page, connection status, notices, language switch
- [x] Table: player areas, zones, stack, turn info, mana pool, cards
- [x] Prompt bar + tests
- [x] Dialogs (confirm, choose, input, order, distribute) + tests
- [x] Game over, undo, concede
- [x] Fixture table test (hidden opponent card shows no name), i18n completeness
- [x] Full runs + CI
- [x] README "Play in the browser", CHANGELOG

## Status log
- 2026-12-18: Phase started on branch `phase-004`. Read phase 003 decisions/open items; no protocol change needed.

- 2026-12-18: Client implemented (reducer, hook, table, dialogs, i18n). 56 Vitest tests green, typecheck and build green. Layout checked with a mocked WebSocket at 1280×800 (Playwright screenshot, not committed): table fits without scrolling.
- 2026-12-18: CI #50299864098 fully green (gateway tests 21 s, web job 8 s). **Phase 004 done** on branch `phase-004`, waiting for the owner's first local game and the merge into `main`.
- 2026-12-18: Owner's local Windows machine set up (Maven 3.9.16, JDK 17, Forge build, see learnings); gateway tests green locally, gateway and web client started for a first game. Merged into `main` (690154d), CI #50322904456 green. **Phase 004 closed.** Feedback from the first real game goes to the open items below.

## Open items
- Not yet played against the real gateway from this workspace (Maven Central blocked, gateway cannot run here). First real game by the owner locally; expect small follow-ups (e.g. Forge prompt texts, button labels).
- Face-down cards of the opponent (morph) are sent with `hidden: true`; the gateway's `findVisibleCard` may reject clicks on them (`unknown_card`), which would make them untargetable. Check when it comes up; the fix belongs in the gateway (resolve by id, Forge decides).
- Counter names are shown as Forge sends them (`P1P1 ×1`); nicer names (`+1/+1`) could be UI translations later.
- Tapped cards are rotated including their text; with images (phase 006) this looks natural, as text cards it is readable but awkward.
- Reply lifecycle relies on `invalid_reply` arriving before the next request; there is no explicit "reply accepted" message. Fine for now; revisit if dialogs flicker.
