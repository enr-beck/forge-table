# forge-table – Plan

## Vision
A browser client for the Forge engine that lets a group of friends play each other online – without installing Forge desktop. Forge stays the only source of rules; we build a thin translation layer and a web UI.

## Architecture

```
Browser (apps/web, React)  ──WebSocket/JSON──▶  Gateway (apps/gateway, Java)  ──Java calls──▶  Forge (vendor/forge)
        ▲                                              │
        └──────── packages/protocol (TS types) ◀───────┘  forgetable.gateway.protocol (Java), contract test
```

- **Forge** talks to any UI only through `forge.gui.interfaces.IGuiGame`; human players are driven by `PlayerControllerHuman`, their clicks go back through `forge.interfaces.IGameController`.
- **Gateway:** one `IGuiGame` per human player. We reuse Forge's own `ProtocolGuiGame` (it already packs every `IGuiGame` call into `ProtocolMethod` + arguments) and plug in our own transport (`IRemote`) that turns those calls into JSON and waits for the browser's reply. Game state is not taken from Forge's delta packets: since the gateway runs in the same process as the engine, it reads the live `GameView` and builds a filtered snapshot per player.
- Forge's own network mode (Netty + Java serialization) is **not** used on the wire; it only serves as a model.
- **Card images:** Scryfall API, cached, following its usage guidelines (rate limit, user agent).
- **Headless Forge start:** own minimal `IGuiBase` (model: `forge-gui/tools/java/ForgeMatrixWriter.java`), assets directory = `vendor/forge/forge-gui/`.

## Phase index

| No. | File | Goal | Status |
|---|---|---|---|
| 001 | [phase-001-scaffold.md](phase-001-scaffold.md) | Monorepo, submodule, Maven build of Forge modules, JDK from Forge, CI | done |
| 002 | [phase-002-feasibility.md](phase-002-feasibility.md) | Headless AI vs AI with decks from text lists | done |
| 003 | [phase-003-gateway.md](phase-003-gateway.md) | Gateway: `IGuiGame` over WebSocket; one human vs AI, driven only via JSON (test console) | done |
| 004 | [phase-004-web-client.md](phase-004-web-client.md) | Minimal React client: hand, battlefield, stack, life, prompt with OK/Cancel, choice dialogs | done |
| 005 | [phase-005-rooms.md](phase-005-rooms.md) | Human vs human: lobby with room code, deck import as text list, reconnect, Playwright smoke test | in progress (branch `phase-005`) |
| 006+ | – | Polish: target arrows, combat damage UI, mana payment, timers, Commander with more players | open |

Phase files from 005 on are created when the phase starts.
