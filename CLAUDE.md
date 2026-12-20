# CLAUDE.md – forge-table

Browser client for the Forge engine so a group of friends can play each other online. Private groups only, not a public service.
The project owner knows TypeScript/React well and Java hardly at all (last used at university). That shapes how Java code is written and explained.

**Language:** everything in the project is English – code, comments, docs, planning, skills, commit messages. The only exceptions are the German UI translations `apps/web/src/i18n/de.json` and `apps/web/src/i18n/preconGuides/de.json`. Chat with the owner may be in German.

**At the start of every session:** read `planning/learnings.md` (index; its topic files only when needed), then the current phase file in `planning/` (see the index in `planning/plan.md`).

## Layout

| Path | Contents |
|---|---|
| `apps/gateway` | Java 17, Maven. Embeds forge-game/forge-ai/forge-gui as libraries and translates `IGuiGame` ↔ JSON (Javalin + WebSocket + Jackson). |
| `apps/web` | React + Vite + TypeScript. |
| `packages/protocol` | TypeScript types of all messages. Java counterpart: package `forgetable.gateway.protocol`. |
| `vendor/forge` | Forge as a git submodule, **unmodified**, pinned to a release tag (`forge.version` in `apps/gateway/pom.xml`). Updating: see `planning/learnings/forge.md`, "Pinning Forge to a release tag". |
| `apps/web/e2e` | The Playwright smoke test; `table.ts` and `scene.config.ts` = helpers for `browser-check`. |
| `scripts/` | `build-forge.sh`, `dev.sh`, `host.sh`, `check-forge-release.sh` (newer Forge tag? daily in CI); `lib.sh` = functions shared by `dev.sh`, `host.sh` and the skills. |
| `.claude/skills/` | Project skills: `browser-check`, `check`, `ci-watch`, `new-phase`, `protocol-change`. |
| `docs/` | User docs the README links to; `docs/images/` = its screenshots. Images we create are always WebP. |
| `planning/` | Plan, phase files, backlog, learnings (index + `learnings/<topic>.md`). |
| `decks/` | Sample decks as text lists; `decks/backup/` is not offered in the client (tests and simulator use it). |

## 1. Strict boundaries
- Only Forge knows game rules.
- The gateway **only translates**: no rules logic, no card logic, no own validation of moves.
- `apps/web` **only displays**: no rules, no card logic, no deriving "what is legal". Legal is whatever Forge offers.
- The protocol lives **only** in `packages/protocol` (TS) and `forgetable.gateway.protocol` (Java). A contract test checks both sides match. New message = both sides + fixture + test.
- A phase that changes the protocol raises the version once on both sides (`packages/protocol/src/version.ts`, `ProtocolVersion.VALUE`); further changes within that unpushed version stay additive.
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
- TypeScript `strict`; no `any` without a comment giving the reason. ESLint and Prettier must pass, Spotless for Java (CI checks all three); switch a rule off only in `eslint.config.mjs`, with the reason.
- Colours only via CSS variables in `apps/web/src/theme.css` (`:root`).
- Visible UI texts only via language files `apps/web/src/i18n/de.json` and `en.json` (guides for Forge's Commander decks: `i18n/preconGuides/`, loaded on demand). Card texts come from Forge.

## 5. Java for beginners
- Keep Java code small and plain: no Spring magic, no dependency-injection frameworks, little abstraction – one more class rather than a clever hierarchy.
- Explain new Java or Maven concepts in 1–2 sentences when they first appear (in chat, as a comment where useful).
- Always show complete build and run commands (with `cd`, environment variables and all flags).

## 6. Saving tokens
- Never explore `vendor/forge` broadly or list directories recursively. First `grep -rn … --include=*.java <module>/src/main/java`, then read only the excerpt (`sed -n a,bp`).
- Never read/search: `vendor/forge/forge-gui/res/` (card scripts, editions, images), `node_modules/`, `target/`, `dist/`, `package-lock.json`, logs.
- Tests, typecheck, lint, formatting: skill `check`; protocol changes: skill `protocol-change`.
- Always pipe other command output (Maven, build) through `2>&1 | tail -40`; run Maven with `-q`.
- While working, run only targeted checks (`check.sh java <Class>`, `check.sh web <file>`). Full run (`check.sh full`) at the end of a phase.
- No subagents for simple searches.
- Recurring procedures: **propose** a skill under `.claude/skills/` (with expected savings), don't create one unasked.
- Hand-over between sessions via the phase file (status log, open items), not via the old chat.

## 7. Phases
- `planning/plan.md`: vision, architecture, phase index.
- One file per phase: `planning/phase-NNN-<shortname>.md` (three digits) with scope, decisions, work packages, status log.
- Environment problems with cause and workaround go to the matching `planning/learnings/<topic>.md`, plus one line in the index `planning/learnings.md`.
- Ideas without a concrete start go unnumbered into `planning/backlog.md` (open items only, grouped by topic, origin in parentheses). When a phase picks one up, move it to *Done and discarded* there with "→ Phase NNN". Read only the needed section (`grep -n`), not the whole file.

## 8. Tests
- Gateway: JUnit 5. Web/protocol: Vitest. A single Playwright smoke test (`apps/web/e2e/two-players.spec.ts`: two browser clients play up to the first turn).
- New protocol message = new test.
- Tests never load card images from Scryfall: CI sets `FT_IMAGES_ENABLED=false`, image tests use a fake `ImageDownloader`. Switch images on only for a test that cannot work without them, with the reason in a comment.
- Gateway game tests (`GatewayGameTest`, `RoomGameTest`, `SelectionCombatTest`) play real games with `TestClient` bots; they use a fixed seed (`TestSeed`), but thread timing can still change the shuffle, so write each test to pass with any draw (other seeds: `-Dtest.seed=…`, or `random`; a failure there may be the draw, not a bug); on a stall they print Forge's thread stacks and write transcripts to `apps/gateway/target/*.jsonl`. Read those with a small `node -e` script before guessing. Run long Maven runs that the skill `check` does not cover (bot run, tournament) in the background with output to a file.
- Visual checks in a real browser: skill `browser-check` (scene and screenshots in the scratchpad, nothing temporary in the repo).

## 9. Versions and documents
- SemVer from 0.1.0, `CHANGELOG.md` (Keep a Changelog): every user-visible change, new setting or protocol version goes under `[Unreleased]` in the same commit series.
- Docs in step with behaviour changes: README (features, quick start, screenshots), `docs/playing.md` (how to play, colours, settings, draft), `docs/hosting.md` (settings, troubleshooting), `docs/development.md` (commands). Keep the README short.
- **README screenshots (`docs/images/`) – check at the end of every phase or fix that changes the web client, and again before every tag:**
  1. What changed since they were taken: `git diff --stat $(git log -1 --format=%h -- docs/images) -- apps/web/src` (includes uncommitted work). No output → they are current.
  2. Otherwise look at the images whose view is affected and compare them with the client. Renew an image if it shows something that now looks different or is gone, or if a new feature belongs in the picture; invisible changes are no reason.
  3. Renew with the skill `browser-check` (`--images`), same file name, scene and size; look at the result before committing and adjust caption and alt text in the README.
  4. Report the result in the closing message and the phase's status log: "screenshots current" or which ones were renewed. If renewing has to wait, put it under the phase's open items.
- Git tags only on explicit instruction.
- Ask before pushing to `main` and before merging into it. Pushes to a phase or `claude/*` branch need no confirmation. After a push run `ci-watch`.

## 10. Licence and name
- GPL-3.0 (embeds Forge).
- No "Magic: The Gathering" branding, no Wizards of the Coast logos in name, texts or assets. The README carries the Fan Content Policy notice.

## 11. Pull Requests
- Every pull request gets at least one matching label when it is created: `gh pr create --label <label> …`.
- The label follows the kind of change; mixed changes get several labels:
  - `bug`: bug fix
  - `enhancement`: new feature or improvement
  - `documentation`: documentation changes only
  - `refactor`: restructuring without behaviour change
  - `test`: tests only, no change to the product (with a fix or feature in the same pull request: in addition to its label)
  - `dependencies`: dependency updates
  - `chore`: maintenance, build, CI, configuration
- Use only labels that exist in the repository; check with `gh label list` first. If no label fits, ask the owner instead of inventing one.
- If setting the labels fails (e.g. missing permissions), create the pull request anyway and tell the owner.

## Commands (quick reference for the owner)

Claude runs tests, typecheck, lint, formatting and fixtures with the skill `check` and the smoke test with `browser-check`, not with the raw commands below: raw Maven builds in place and would disturb a running gateway. The other commands are for both.

```bash
# Once, and after every submodule update: install Forge modules into the local Maven repo (~/.m2)
cd <repo> && ./scripts/build-forge.sh 2>&1 | tail -40

# Format the Java code (CI runs spotless:check)
cd <repo>/apps/gateway && mvn -q spotless:apply 2>&1 | tail -40

# Gateway tests (one class: -Dtest=HiddenInfoTest; after changing forge.version always `mvn -q clean test`)
cd <repo>/apps/gateway && mvn -q test 2>&1 | tail -40

# One headless game, AI vs AI
cd <repo>/apps/gateway && mvn -q compile exec:exec@sim -Dsim.deck1=../../decks/backup/red-aggro.txt -Dsim.deck2=../../decks/backup/green-stompy.txt 2>&1 | tail -40

# Gateway server (web client build at http://localhost:8080 if built, test console at /console/)
cd <repo>/apps/gateway && mvn -q compile exec:exec@gateway

# Protocol fixtures (after changing packages/protocol/src/fixtures.ts)
cd <repo> && npm run fixtures -w @forge-table/protocol

# Host for friends: build, Cloudflare Quick Tunnel, gateway; prints the address (Ctrl+C stops all)
cd <repo> && ./scripts/host.sh

# Gateway + web client on this machine, http://localhost:5173 (Ctrl+C stops both)
cd <repo> && ./scripts/dev.sh

# Web client dev server only (http://localhost:5173, needs the gateway running)
cd <repo> && npm run dev -w @forge-table/web

# Web + protocol (fix formatting: npm run format)
cd <repo> && npm install && npm run typecheck && npm run lint && npm run format:check && npm test 2>&1 | tail -40

# Playwright smoke test (starts gateway + Vite itself; once: npx playwright install chromium)
cd <repo>/apps/web && npx playwright test 2>&1 | grep -v '^\[WebServer\]' | tail -40
```

## Environment note (owner's Windows machine)
Details and causes in `planning/learnings/windows.md`; the short version:
- Use the Bash tool (Git Bash) for the commands above. Before any direct Maven command (`dev.sh`, `host.sh` and the skills do this themselves): `export JAVA_HOME="/c/Program Files/BellSoft/LibericaJDK-17"; export PATH="$JAVA_HOME/bin:/c/Users/User/tools/apache-maven-3.9.16/bin:$PATH"` (Java 8 is first on `PATH` otherwise).
- No Python: scripted changes with `node -e` or a `.mjs` file in the scratchpad.
- Stopping `mvn exec:exec@gateway` leaves `java.exe` on port 8080: PowerShell `Get-NetTCPConnection -LocalPort 8080 -State Listen | % { Stop-Process -Id $_.OwningProcess }`.
- After `npm install`, revert `package-lock.json` if only `"peer": true` lines were dropped.

## Environment note (Claude cloud workspace)
`repo.maven.apache.org` is blocked there; with a mirror to `repo1.maven.org` in `~/.m2/settings.xml` Maven works (`planning/learnings/cloud-workspace.md`). Still verify Java via CI (push to the phase branch or the `claude/*` session branch – CI runs on `main`, `phase-*` and `claude/**` – then run the `ci-watch` skill: `.claude/skills/ci-watch/ci-watch.sh`) and check Forge signatures with `grep`.
