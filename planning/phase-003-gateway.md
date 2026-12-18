# Phase 003 – Gateway (IGuiGame over WebSocket)

## Scope
One human plays against the Forge AI, controlled only through JSON over a WebSocket. A small test console page served by the gateway lets you type and send messages by hand. No React UI yet (phase 004), no rooms/lobby/reconnect yet (phase 005).

## Decisions
- **Reuse `ProtocolGuiGame` instead of implementing `IGuiGame` ourselves.** `forge.gamemodes.net.ProtocolGuiGame` has a public constructor taking an `IRemote` and turns every `IGuiGame` call into a `GuiGameEvent(ProtocolMethod, args)`. Our `JsonGuiRemote implements IRemote` receives these in-process (plain Java objects, no serialization) and translates them. Saves writing ~60 methods by hand and follows Forge's own server path (`RemoteClientGuiGame` is a thin subclass of it).
- **State = snapshot from the live `GameView`, not Forge's delta packets.** `setGameView`, `applyDelta`, `openView`, `showCombat`, `showManaPool`, `hideManaPool`, `finishGame`, `afterGameEnd` are only used as "state changed" signals. The gateway then projects the live `GameView` into a JSON `GameState` for that player (`ViewProjector`). Simple and correct; optimisation (JSON diff) later if needed.
- **Hidden information by construction:** a card is sent with details only if Forge's `gui.mayView(card)` is true (`AbstractGuiGame` implements `IMayViewCards`, using `CardView.canBeShownToAny(localPlayers)`). Libraries are sent as counts only. Other players' hands: count plus only the cards Forge lets us see. Face-down cards: only the current (face-down) state is sent, never the alternate state.
- **Wiring through `HostedMatch`** (forge-gui, no Swing): `startMatch(rules, variants, players, Map.of(human, gui), null)`. It sets `PlayerControllerHuman.setGui(gui)`, calls `gui.setOriginalGameController(...)` (so `gui.getGameController()` gives us the `IGameController` for clicks) and starts the game on its own thread.
- **Blocking calls** (`confirm`, `getChoices`, `chooseSingleEntityForEffect`, `getAbilityToPlay`, `order`, `assignCombatDamage`, …) become a `request` with a `requestId`. The game thread waits (timeout `FT_REPLY_TIMEOUT_SECONDS`, then `null` = cancel, like Forge's `ReplyPool.cancelAll`). The reply refers to options **by index**; the gateway maps indices back to the exact objects Forge offered. Only protocol validation (index range, count), no rules.
- **Five request kinds cover everything needed for a 1v1 game:** `confirm`, `choose` (also option dialogs and ability choice), `input`, `order` (also `manipulateCardList`), `distribute` (combat damage, generic amounts). `showPlanarDiceResult` is answered with an acknowledgement; `sideboard` is not reachable with one game per match and is answered with `null` + log line.
- **Client actions run on one action thread per session**, never on the WebSocket thread: a click (`selectCard`) can itself trigger a blocking request (e.g. `getAbilityToPlay` for cards with several abilities). Forge's server does the same (`FThreads.invokeInBackgroundThread`). `selectCard` is called with `triggerEvent = null`, which makes Forge hide unplayable abilities.
- **Ids:** cards and players are referenced by Forge's trackable ids (`EntityRef {kind, id}`). Incoming ids are resolved only among objects the player may see.
- **Security in this phase:** origin check (allow list `FT_ALLOWED_ORIGINS`, missing origin rejected), message size limit (`FT_MAX_MESSAGE_BYTES`), automatic WebSocket pings. Rooms, invite codes, rate limits and session tokens follow in phase 005.
- **Jetty conflict:** forge-gui depends on Jetty 9 but no Forge code we use imports it; it is excluded so Javalin 6 can use Jetty 11.
- **Test console** (`apps/gateway/src/main/resources/public/console.html`) is a developer tool, plain HTML/JS, English only; the i18n/theme rules apply to `apps/web`.
- **Contract test:** TS fixtures (`packages/protocol/src/fixtures.ts`, typed with the protocol types) are written to `packages/protocol/fixtures/*.json` by `npm run fixtures -w @forge-table/protocol`. Vitest checks the JSON is up to date and covers every message type; JUnit deserializes every fixture into the Java records and serializes it back (tree equality), with strict Jackson settings.
- **End-to-end test in CI:** `GameHarness` starts the gateway in-process, connects with Java's built-in WebSocket client and plays a whole game with a "click OK / take defaults" bot until the AI wins. `GatewayGameTest` checks the flow, `HiddenInfoTest` checks every received state for leaks.

## Protocol (version 2)
Server → client: `welcome`, `state`, `prompt`, `buttons`, `request`, `requestCancelled`, `notice`, `gameOver`, `error`, `pong`.
Client → server: `startVsAi`, `action` (`selectCard`, `selectPlayer`, `ok`, `cancel`, `useMana`, `undo`, `concede`), `reply` (`confirm`, `indices`, `text`, `amounts`), `ping`.
Details: `packages/protocol/src/messages.ts`.

## Work packages
- [x] Protocol types (TS) + fixtures + Vitest
- [x] Protocol records (Java) + `ProtocolJson` + `ProtocolContractTest`
- [x] `Config` extended (host, port, origins, message size, reply timeout, default AI deck)
- [x] `ViewProjector` (snapshot, labels, id resolution)
- [x] `JsonGuiRemote` + `RequestMapper` (non-blocking events, blocking requests, reply conversion)
- [x] `Session`, `GatewayServer`, `GatewayMain`
- [x] Test console
- [x] `GameHarness`, `GatewayGameTest`, `HiddenInfoTest`
- [x] CI green on `phase-003`
- [x] Docs: README run instructions, CHANGELOG, this file

## Status log
- 2026-12-18: Forge research done (see decisions). Started implementation on branch `phase-003`.
- 2026-12-18: CI #50291795512: everything compiles; 9/10 tests green; the game froze at the first question. Cause: headless GUI claimed every thread was the GUI thread (see learnings.md). Fixed with a dedicated GUI thread.
- 2026-12-18: CI #50292906817: game ran to turn 3, then waited for a discard (card selection with OK disabled) – limitation of the test bot, not the gateway. Bot now cancels or clicks its first hand card when OK is disabled.
- 2026-12-18: CI #50294082350 fully green: contract tests, `HiddenInfoTest` and `GatewayGameTest` (a whole game human-bot vs AI through the WebSocket) in 28 s including Forge start. **Phase 003 done**, waiting for merge into `main`.

## Open items
- Discarding, attacking, blocking and targeting are card/player clicks on an Input (prompt + buttons), not requests. The web client (phase 004) must offer clicking cards and players whenever a prompt is shown.
- Lands show `manaCost: "no cost"` and non-planeswalkers `loyalty: ""` (Forge's own strings); phase 004 decides how to display them.
- `distribute` replies are passed to Forge unvalidated except for count/length; check how Forge reacts to an illegal combat damage split (phase 006 builds the real UI).
- `SoundSystem.instance` is subscribed by `HostedMatch`; our headless GUI returns `null` audio clips – watch for errors in CI.
