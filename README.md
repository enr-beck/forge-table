# forge-table

Play card games with your friends in the browser, using the open-source [Forge](https://github.com/Card-Forge/forge) rules engine.
forge-table is meant for private groups of friends, not as a public service.

> **Status:** early (0.1.0, phase 004). You can play a whole game against the Forge AI in the browser. Human vs human (rooms, invite codes) comes in phase 005 – see `planning/plan.md`.

## Layout

| Path | What |
|---|---|
| `apps/gateway` | Java 17 / Maven. Embeds Forge and translates its GUI interface to JSON over WebSocket (`/ws`); serves a test console at `/`. |
| `apps/web` | React + Vite + TypeScript client. |
| `packages/protocol` | TypeScript message types; the Java counterpart is `forgetable.gateway.protocol`. |
| `vendor/forge` | Forge as an unmodified git submodule. |
| `decks/` | Sample decks as plain-text lists. |

## Requirements

- JDK 17 or newer (Forge targets Java 17), Maven 3.9+
- Node.js 22+
- Network access to Maven Central and the npm registry

## Getting started

```bash
git clone --recurse-submodules https://github.com/enr-beck/forge-table.git
cd forge-table

# 1. Install Forge's modules into your local Maven repository (~/.m2). Takes a few minutes.
./scripts/build-forge.sh

# 2. Gateway tests
cd apps/gateway
mvn -q test

# 3. AI vs AI: one headless game with the two sample decks
mvn -q compile exec:exec@sim
# other decks:
mvn -q compile exec:exec@sim -Dsim.deck1=../../decks/red-aggro.txt -Dsim.deck2=/path/to/my-deck.txt

# 4. Gateway: then open http://localhost:8080 (test console), press Connect,
#    then send createRoom (AI), setDeck (red), setReady
mvn -q compile exec:exec@gateway

# 5. Web client: see "Play in the browser" below

# 6. Smoke test: two browsers play up to the first turn (starts gateway and web client itself;
#    once: npx playwright install chromium)
cd ../web
npm run e2e
```

Deck lists use one card per line: `4 Lightning Bolt`, `4x Lightning Bolt` or `Lightning Bolt`. A trailing `(SET) 123` is ignored, `#` starts a comment, a `Sideboard` line starts the sideboard.

## Play in the browser

You need two processes in two terminals: the gateway (Java, runs Forge) and the web client (Vite dev server).

```bash
# Terminal 1: gateway on port 8080 (first time: run ./scripts/build-forge.sh before, see above)
cd forge-table/apps/gateway
mvn -q compile exec:exec@gateway

# Terminal 2: web client on port 5173
cd forge-table
npm install
npm run dev -w @forge-table/web
```

Then open **http://localhost:5173** (use `localhost`, not `127.0.0.1`: the gateway only accepts the origins in `FT_ALLOWED_ORIGINS`). The badge at the top right must say "Connected". Enter your name and keep or change the deck list (prefilled with `decks/red-aggro.txt`; the browser remembers your last deck). Then:

- **Play vs AI:** optionally give the AI a deck of its own, press **Play vs AI**. The game starts as soon as the gateway has accepted your deck.
- **Play with a friend:** press **Create room**. The lobby shows a six-character invite code; send it to your friend. Your friend enters it under **Invite code** and presses **Join**. Each of you checks the deck (**Use this deck**, the gateway reports unknown card names) and presses **Ready**; the game starts when both are ready.

To try it alone, open the second player in a second browser window or tab: each tab keeps its own seat.

Friends on other computers need to reach your gateway and web client; hosting is planned for phase 006 (see `planning/plan.md`). In a LAN, start the gateway with `FT_HOST=0.0.0.0`, start the web client with `npm run dev -w @forge-table/web -- --host`, add the web client's address (e.g. `http://192.168.1.20:5173`) to `FT_ALLOWED_ORIGINS`, and point `VITE_GATEWAY_URL` at your machine (see below).

**Lost connection:** the client reconnects by itself and takes its seat back (state, prompt and open questions come back). During a game the seat is kept for `FT_RECONNECT_GRACE_SECONDS` (default 120 s); if the player is not back by then, Forge concedes for them. Reloading the page also keeps the seat.

How to play:
- The bar at the bottom shows Forge's prompt and its two buttons (e.g. *OK* / *End Turn*).
- Click cards to play them, attack, block, pick targets or discard; click a player's name badge to target that player. The client sends every click to Forge, which decides what it means.
- Click a mana symbol in your mana pool to spend floating mana.
- Questions (mulligan, choices, numbers, ordering, damage split) open as dialogs.
- *Undo* takes back what Forge allows to undo (e.g. tapping a land); *Concede* asks first.
- After the game, *New game* leaves the room and returns to the start page.

The web client reads `VITE_GATEWAY_URL` (default `ws://localhost:8080/ws`) and `VITE_PING_INTERVAL_MS` (default 15000); see `apps/web/.env.example`. To use a different gateway, e.g.:

```bash
cd forge-table
VITE_GATEWAY_URL=ws://192.168.1.20:8080/ws npm run dev -w @forge-table/web
```

(and add the client's origin to the gateway's `FT_ALLOWED_ORIGINS`).

## Configuration

The gateway reads environment variables with the prefix `FT_`; see `.env.example` for all settings and defaults. The web client reads `VITE_*` variables; see `apps/web/.env.example`.

## Licence

GPL-3.0-or-later, because forge-table embeds Forge (GPL-3.0). See `LICENSE`.

## Fan content notice

forge-table is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. It is not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
Card images are loaded from the Scryfall API in accordance with its usage guidelines; forge-table ships no card images.
