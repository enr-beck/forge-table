# CLAUDE.md – forge-table

Browser client for the Forge engine so a group of friends can play each other online. Private groups only, not a public service.
The owner knows TypeScript/React well and Java hardly at all (last used at university). That shapes how Java code is written and explained.

**Language:** everything in the project is English – code, comments, docs, planning, skills, commit messages. The only exceptions are the German UI translations `apps/web/src/i18n/de.json` and `apps/web/src/i18n/preconGuides/de.json`. Chat with the owner may be in German.

**At the start of every session:** read `planning/learnings.md` (index; its topic files only when needed), then the current phase file in `planning/` (index in `planning/plan.md`). They hold the decisions and the environment problems that are not visible in the code.

**Done means:** `scripts/check.sh` passes (formatting, lint, typecheck, web/protocol tests, contract and hidden-info tests; in cloud sessions a Stop hook runs it), and at the end of a phase `scripts/check.sh --full` (all gateway game tests). CI additionally runs the web build, the AI simulator and the Playwright smoke test.

## 1. Strict boundaries
Only Forge knows the game rules; everything else would drift from it.
- The gateway only translates `IGuiGame` ↔ JSON: no rules or card logic, no own validation of moves.
- `apps/web` only displays: no rules, no card logic, no deriving "what is legal". Legal is whatever Forge offers.
- The protocol lives only in `packages/protocol` (TS) and `forgetable.gateway.protocol` (Java); a contract test checks both sides match. New message = both sides + fixture + test (skill `protocol-change`).
- A phase that changes the protocol raises the version once on both sides (`packages/protocol/src/version.ts`, `ProtocolVersion.VALUE`); further changes within that unpushed version stay additive.
- `vendor/forge` is a git submodule, unmodified and pinned to a release tag (`forge.version` in `apps/gateway/pom.xml`), so updates stay a tag bump (`planning/learnings/forge.md`). Patch it only if there is no other way, with the reason in the phase file.
- Every workaround for a bug in Forge gets a test that notices when it is no longer needed: named `forgeStill…`, it asserts Forge's own faulty behaviour, past our workaround, so it fails once a new Forge version fixes the bug; its message says what to remove. Add the cause and the workaround to `planning/learnings/forge.md`.

## 2. Hidden information
- Each client receives only its own filtered view: no opponents' hand cards, no library order, no face-down/morph cards of others.
- Filtering happens in the gateway using Forge's visibility (`IMayViewCards`, `CardView.canBeShownTo…`), not with own rules.
- `HiddenInfoTest` covers this and runs on every protocol change.

## 3. Security (lean, friends only)
- Rooms with invite codes, origin check, message size and rate limits, heartbeat; reconnect with session tokens, stored hashed only.
- Operational limits are configuration via environment variables (prefix `FT_`), not constants in code, so a host can tune them without a build. Defaults live in exactly one place (`Config` class) and in `.env.example`.

## 4. Code
- TypeScript `strict`; `any` only with a comment giving the reason. ESLint, Prettier and Spotless (Java) are enforced by `scripts/check.sh` and CI; switch a rule off only in `eslint.config.mjs`, with the reason.
- Colours only via CSS variables in `apps/web/src/theme.css` (`:root`), so themes keep working.
- Visible UI texts only via `apps/web/src/i18n/de.json` and `en.json` (guides for the precon decks: `i18n/preconGuides/`, loaded on demand). Card texts come from Forge.
- Images we create are WebP.

## 5. Java for beginners
- Keep Java code small and plain: no Spring magic, no dependency-injection frameworks, little abstraction – one more class rather than a clever hierarchy.
- Explain new Java or Maven concepts in 1–2 sentences when they first appear (in chat, as a comment where useful).
- Always show the owner complete build and run commands (with `cd`, environment variables and all flags).

## 6. Working economically
- `vendor/forge` is huge: search it with `grep -rn … --include=*.java <module>/src/main/java` and read excerpts; skip `vendor/forge/forge-gui/res/` (card scripts, images), `node_modules/`, `target/`, `dist/`, `package-lock.json` and logs.
- Checks: skill `check` while working (`check.sh java <Class>`, `check.sh web <file>`), `scripts/check.sh` before committing, `--full` at the end of a phase. Raw Maven builds in place and would disturb a running gateway on the owner's machine.
- Recurring procedures: propose a skill under `.claude/skills/` (with expected savings), don't create one unasked.
- Hand-over between sessions via the phase file (status log, open items), not via the old chat.

## 7. Phases
- `planning/plan.md`: vision, architecture, phase index. One file per phase: `planning/phase-NNN-<shortname>.md` (three digits, skill `new-phase`) with scope, decisions, work packages, status log.
- Environment problems with cause and workaround go to the matching `planning/learnings/<topic>.md`, plus one line in the index `planning/learnings.md`.
- Ideas without a concrete start go unnumbered into `planning/backlog.md` (open items only, grouped by topic, origin in parentheses). When a phase picks one up, move it to *Done and discarded* with "→ Phase NNN".

## 8. Tests
- Gateway: JUnit 5. Web/protocol: Vitest. Playwright: one smoke test (`apps/web/e2e/two-players.spec.ts`) and the intro (`intro.spec.ts`), which needs a real browser; visual checks go through the skill `browser-check` (scene and screenshots in the scratchpad, nothing temporary in the repo).
- New protocol message = new test.
- Every feature that shows at the table gets a scenario to try it by hand (`apps/gateway/src/test/resources/scenarios/`, with a `# Goal:` / `# Try:` / `# Expect:` head, `docs/development.md`): the test's own file if it fits, otherwise a `try/try-<group>-<topic>.txt` in the same folder (groups: `docs/development.md`) that no test reads (only those are in the list of `dev.sh --scenarios`). The closing message of the phase names it with the command `./scripts/dev.sh --scenario <name>`.
- Tests never load card images from Scryfall (`FT_IMAGES_ENABLED=false`, fake `ImageDownloader`), to keep them offline and fast. Switch images on only for a test that cannot work without them, with the reason in a comment.
- Gateway game tests play real games with `TestClient` bots and a fixed seed (`TestSeed`), but thread timing can still change the shuffle, so write each test to pass with any draw (`-Dtest.seed=…` or `random`; a failure there may be the draw, not a bug). On a stall they print Forge's thread stacks and write transcripts to `apps/gateway/target/*.jsonl`: read those with a small `node -e` script before guessing. Run long Maven runs the skill `check` does not cover (bot run, tournament) in the background with output to a file.

## 9. Versions and documents
- SemVer from 0.1.0, `CHANGELOG.md` (Keep a Changelog): every user-visible change, new setting or protocol version goes under `[Unreleased]` in the same commit series.
- Docs in step with behaviour changes: README (short: features, quick start, screenshots), `docs/playing.md`, `docs/hosting.md`, `docs/development.md`.
- **README screenshots (`docs/images/`)** – check at the end of every phase or fix that changes the web client, and before every tag:
  1. `git diff --stat $(git log -1 --format=%h -- docs/images) -- apps/web/src` – no output → current.
  2. Otherwise compare the affected images with the client. Renew one if it shows something that now looks different or is gone, or if a new feature belongs in it; invisible changes are no reason.
  3. Renew with `browser-check --images` (same file name, scene and size), look at the result, adjust caption and alt text.
  4. Report "screenshots current" or which were renewed in the closing message and the phase's status log; if renewing has to wait, put it under the phase's open items.
- **Page on softcapgames.com:** the website shows a page about Forge Table and reads it from `docs/website/` on `main` every night, and a few minutes after each change there (`.github/workflows/website.yml`). `scripts/website.mjs` has the texts (German and English) and writes the folder, `npm test` fails if it is out of date. When a change makes the texts wrong, or before a tag, adjust them there (a release gets an entry in `highlights`) and run `npm run website`, also after renewing `docs/images/start.webp` or a picture in `docs/images/website/`. Those come from `browser-check/doc-images.sh --website` (German and English) and are renewed like the README screenshots. Card images only in screenshots of the game, never a card on its own (owner, 2027-01-01); `notice` in the texts names Wizards of the Coast and Scryfall.
- **Reminder for these texts:** `.github/workflows/website-texts.yml` (`scripts/website-reminder.mjs`) fails a pull request that has a new entry under `### Added` but leaves `scripts/website.mjs` unchanged. Then read `TEXTS` there first, German and English. If the feature belongs in them or makes something wrong, change them and run `npm run website`. Only if you have read them and they still fit, put a line of its own into the description of the pull request: `Website texts: not affected, because <reason>`, with the reason for this feature. Before opening the pull request: `node scripts/website-reminder.mjs origin/main HEAD`.
- **Release regularly** (owner, 2026-12-29): softcapgames.com shows the released versions, so finished work must not pile up under `[Unreleased]`. At the end of a phase or a series of fixes, look at `[Unreleased]` on `main`: with a new feature for players, or when the last version is more than a week old and there is anything for players, propose the next version in the closing message (feature or protocol change: minor, only fixes: patch). When the owner agrees, prepare it on `claude/release-X.Y.Z`: changelog section with date and a short summary, version in the four files of `release-version.test.ts` and `package-lock.json`, screenshots, highlight and `npm run website`.
- Git tags only on explicit instruction (a tag is a release for the friends).
- Ask before pushing to `main` and before merging into it; the owner reviews what lands there. Pushes to a phase or `claude/*` branch need no confirmation; after a push run `ci-watch`.
- Branch names say what the work is: `claude/phase-NNN-<shortname>` for a phase, otherwise `claude/<topic>` in 2–4 kebab-case words (e.g. `claude/divide-damage-text`). Cloud sessions start on a generated branch (`claude/project-thread-<id>`, `claude/<adjective>-<name>-<id>`): as soon as the topic is clear and before the first push, switch with `git checkout -b claude/<topic>` (check `git ls-remote --heads origin claude/<topic>` first: the name must be new), push only that branch and name it in the reply. If the push of the new name is refused, stay on the generated branch and say so.

## 10. Licence and name
- GPL-3.0 (embeds Forge).
- No "Magic: The Gathering" branding, no Wizards of the Coast logos in name, texts or assets. One exception (owner, 2026-12-23): set symbols from the font Keyrune, only small beside the set's name, never in the app icon or the project's name; the README names Wizards as the owner of these trademarks. The README carries the Fan Content Policy notice.

## 11. Pull Requests
- Create a pull request only after the owner has confirmed it, in every session (local and cloud). Committing and pushing to a phase or `claude/*` branch stays fine; then report the branch and ask "Create the pull request?" instead of opening it.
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

Claude uses the skills `check` and `browser-check` instead of the raw test commands; `docs/development.md` has the full list.

```bash
# Once, and after every submodule update: install Forge modules into ~/.m2
cd <repo> && ./scripts/build-forge.sh 2>&1 | tail -40

# Everything that has to pass before a PR
cd <repo> && ./scripts/check.sh

# Format Java and TypeScript
cd <repo> && .claude/skills/check/check.sh fix

# One headless game, AI vs AI
cd <repo>/apps/gateway && mvn -q compile exec:exec@sim -Dsim.deck1=../../decks/backup/red-aggro.txt -Dsim.deck2=../../decks/backup/green-stompy.txt 2>&1 | tail -40

# Gateway + web client on this machine, http://localhost:5173 (Ctrl+C stops both)
cd <repo> && ./scripts/dev.sh

# Host for friends: build, Cloudflare Quick Tunnel, gateway; prints the address (Ctrl+C stops all)
cd <repo> && ./scripts/host.sh

# Protocol fixtures (after changing packages/protocol/src/fixtures.ts)
cd <repo> && npm run fixtures -w @forge-table/protocol
```

## Environment note (owner's Windows machine)
Details in `planning/learnings/windows.md`:
- Use the Bash tool (Git Bash). Before any direct Maven command (`dev.sh`, `host.sh`, `scripts/check.sh` and the skills do this themselves): `export JAVA_HOME="/c/Program Files/BellSoft/LibericaJDK-17"; export PATH="$JAVA_HOME/bin:/c/Users/User/tools/apache-maven-3.9.16/bin:$PATH"` (Java 8 is first on `PATH` otherwise).
- No Python: scripted changes with `node -e` or a `.mjs` file in the scratchpad.
- Stopping `mvn exec:exec@gateway` leaves `java.exe` on port 8080: PowerShell `Get-NetTCPConnection -LocalPort 8080 -State Listen | % { Stop-Process -Id $_.OwningProcess }`.
- After `npm install`, revert `package-lock.json` if only `"peer": true` lines were dropped.

## Environment note (owner's Mac)
Set-up: `docs/development.md`, "Development on a Mac"; details in `planning/learnings/macos.md`. The Windows note above does not apply there.
- Before any direct Maven command (the scripts and skills do this themselves): `export JAVA_HOME="$(/usr/libexec/java_home -v 17)"`.
- Scripts must run with the old bash 3.2 and the BSD tools of macOS: no `mapfile`, no `\|`, `\t` or `\x1b` in `sed`, no `grep -P`.
- Port still taken: `lsof -ti tcp:8080 -sTCP:LISTEN | xargs kill`.

## Environment note (Claude cloud workspace)
`repo.maven.apache.org` is blocked there; `scripts/check.sh` sets up a mirror to `repo1.maven.org` in `~/.m2/settings.xml` if none exists (`planning/learnings/cloud-workspace.md`). Still verify Java via CI (push to the phase or `claude/*` branch, then `.claude/skills/ci-watch/ci-watch.sh`). Deny rules and the Stop hook in `.claude/settings.json` only load in sessions with this single repo.
