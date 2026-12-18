# CLAUDE.md – forge-table

Browser client for the Forge engine so a group of friends can play each other online. Private groups only, not a public service.
The project owner knows TypeScript/React well and Java hardly at all (last used at university). That shapes how Java code is written and explained.

**Language:** everything in the project is English – code, comments, docs, planning, skills, commit messages. The only exception is the German UI translation `apps/web/src/i18n/de.json`. Chat with the owner may be in German.

**At the start of every session:** read `planning/learnings.md`, then the current phase file in `planning/` (see the index in `planning/plan.md`).

## Layout

| Path | Contents |
|---|---|
| `apps/gateway` | Java 17, Maven. Embeds forge-game/forge-ai/forge-gui as libraries and translates `IGuiGame` ↔ JSON (Javalin + WebSocket + Jackson). |
| `apps/web` | React + Vite + TypeScript. |
| `packages/protocol` | TypeScript types of all messages. Java counterpart: package `forgetable.gateway.protocol`. |
| `vendor/forge` | Forge as a git submodule, **unmodified**. |
| `planning/` | Plan, phase files, backlog, learnings. |
| `decks/` | Sample decks as text lists. |

## 1. Strict boundaries
- Only Forge knows game rules.
- The gateway **only translates**: no rules logic, no card logic, no own validation of moves.
- `apps/web` **only displays**: no rules, no card logic, no deriving "what is legal". Legal is whatever Forge offers.
- The protocol lives **only** in `packages/protocol` (TS) and `forgetable.gateway.protocol` (Java). A contract test checks both sides match. New message = both sides + test.
- Patches to `vendor/forge` only if there is no other way – then with the reason in the phase file.

## 2. Hidden information
- Each client receives only its own filtered view: no opponents' hand cards, no library order, no face-down/morph cards of others.
- Filtering happens in the gateway using Forge's visibility (`IMayViewCards`, `CardView.canBeShownTo…`), not with own rules.
- A dedicated test (`HiddenInfoTest`) covers this and runs on every protocol change.

## 3. Security (lean, friends only)
- Rooms with invite codes, origin check, message size and rate limits, heartbeat.
- Reconnect with session tokens; store tokens hashed only.
- Operational limits are **configuration via environment variables** (prefix `FT_`), never constants in code. Defaults live in exactly one place (`Config` class) and in `.env.example`.

## 4. Code
- TypeScript `strict`; no `any` without a comment giving the reason.
- Colours only via CSS variables in `apps/web/src/theme.css` (`:root`).
- Visible UI texts only via language files `apps/web/src/i18n/de.json` and `en.json`. Card texts come from Forge.

## 5. Java for beginners
- Keep Java code small and plain: no Spring magic, no dependency-injection frameworks, little abstraction – one more class rather than a clever hierarchy.
- Explain new Java or Maven concepts in 1–2 sentences when they first appear (in chat, as a comment where useful).
- Always show complete build and run commands (with `cd`, environment variables and all flags).

## 6. Saving tokens
- Never explore `vendor/forge` broadly or list directories recursively. First `grep -rn … --include=*.java <module>/src/main/java`, then read only the excerpt (`sed -n a,bp`).
- Never read/search: `vendor/forge/forge-gui/res/` (card scripts, editions, images), `node_modules/`, `target/`, `dist/`, `package-lock.json`, logs.
- Always pipe command output (Maven, tests, build) through `2>&1 | tail -40`; run Maven with `-q`.
- While working, run only targeted checks (one test class: `mvn -q test -Dtest=Class`, one test file: `npx vitest run path`, typecheck of the affected workspace only). Full run at the end of a phase.
- No subagents for simple searches.
- Recurring procedures: **propose** a skill under `.claude/skills/` (with expected savings), don't create one unasked.
- Hand-over between sessions via the phase file (status log, open items), not via the old chat.

## 7. Phases
- `planning/plan.md`: vision, architecture, phase index.
- One file per phase: `planning/phase-NNN-<shortname>.md` (three digits) with scope, decisions, work packages, status log.
- Environment problems with cause and workaround go to `planning/learnings.md`.
- Ideas without a concrete start go unnumbered into `planning/backlog.md` (open items only, grouped by topic, origin in parentheses). When a phase picks one up, move it to *Done and discarded* there with "→ Phase NNN". Read only the needed section (`grep -n`), not the whole file.

## 8. Tests
- Gateway: JUnit 5. Web/protocol: Vitest. A single Playwright smoke test (two browser clients play up to the first turn), from phase 005.
- New protocol message = new test.

## 9. Versions and documents
- SemVer from 0.1.0, `CHANGELOG.md` (Keep a Changelog).
- Git tags only on explicit instruction.
- Ask before pushing to `main` (and before merging into it). Phase 006 works directly on `main`, so every push needs confirmation.

## 10. Licence and name
- GPL-3.0 (embeds Forge).
- No "Magic: The Gathering" branding, no Wizards of the Coast logos in name, texts or assets. The README carries the Fan Content Policy notice.

## Commands (quick reference)

```bash
# Once, and after every submodule update: install Forge modules into the local Maven repo (~/.m2)
cd <repo> && ./scripts/build-forge.sh 2>&1 | tail -40

# Gateway tests
cd <repo>/apps/gateway && mvn -q test 2>&1 | tail -40

# Phase 002: AI vs AI
cd <repo>/apps/gateway && mvn -q compile exec:exec@sim -Dsim.deck1=../../decks/red-aggro.txt -Dsim.deck2=../../decks/green-stompy.txt 2>&1 | tail -40

# Gateway server (web client build at http://localhost:8080 if built, test console at /console/)
cd <repo>/apps/gateway && mvn -q compile exec:exec@gateway

# Protocol fixtures (after changing packages/protocol/src/fixtures.ts)
cd <repo> && npm run fixtures -w @forge-table/protocol

# Host for friends: build, Cloudflare Quick Tunnel, gateway; prints the address (Ctrl+C stops all)
cd <repo> && ./scripts/host.sh

# Web client dev server (http://localhost:5173, needs the gateway running)
cd <repo> && npm run dev -w @forge-table/web

# Web + protocol
cd <repo> && npm install && npm run typecheck && npm test 2>&1 | tail -40

# Playwright smoke test (starts gateway + Vite itself; once: npx playwright install chromium)
cd <repo>/apps/web && npx playwright test 2>&1 | grep -v '^\[WebServer\]' | tail -40
```

## Environment note (Claude cloud workspace)
Maven Central is blocked there, so Java cannot be compiled in that workspace. Verify Java via CI (push to the phase branch, then run the `ci-watch` skill: `.claude/skills/ci-watch/ci-watch.sh`) and check Forge signatures with `grep`. See `planning/learnings.md`.
