# forge-table

Play card games with your friends in the browser, using the open-source [Forge](https://github.com/Card-Forge/forge) rules engine.
forge-table is meant for private groups of friends, not as a public service.

> **Status:** early (0.1.0, phase 003). You can play against the AI through the gateway's JSON test console. The real browser table comes in phase 004 – see `planning/plan.md`.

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

# 4. Gateway: then open http://localhost:8080 (test console), press Connect, then send startVsAi
mvn -q compile exec:exec@gateway

# 5. Web client (scaffold)
cd ../..
npm install
npm run dev -w @forge-table/web
```

Deck lists use one card per line: `4 Lightning Bolt`, `4x Lightning Bolt` or `Lightning Bolt`. A trailing `(SET) 123` is ignored, `#` starts a comment, a `Sideboard` line starts the sideboard.

## Configuration

The gateway reads environment variables with the prefix `FT_`; see `.env.example` for all settings and defaults.

## Licence

GPL-3.0-or-later, because forge-table embeds Forge (GPL-3.0). See `LICENSE`.

## Fan content notice

forge-table is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. It is not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
Card images are loaded from the Scryfall API in accordance with its usage guidelines; forge-table ships no card images.
