# Development

Set up first: [Quick start in the README](../README.md#quick-start).

## Development on a Mac

Apple and Intel processors both work. Once, with [Homebrew](https://brew.sh):

```bash
brew install --cask temurin@17
brew install maven node gh cloudflared   # gh: only for ci-watch; cloudflared: only for host.sh
echo 'export JAVA_HOME="$(/usr/libexec/java_home -v 17)"' >> ~/.zshrc && source ~/.zshrc

git clone --recurse-submodules --shallow-submodules https://github.com/enr-beck/forge-table.git
cd forge-table
./scripts/build-forge.sh
npm install
(cd apps/web && npx playwright install chromium)   # only for the smoke test and browser-check
```

- **Cloned already?** Skip `git clone`. If `vendor/forge` is empty (cloned without `--recurse-submodules`), run `git submodule update --init --depth 1 vendor/forge` in the repository.
- **JDK 17 already installed?** `/usr/libexec/java_home -V` lists all JDKs; with a 17 among them, skip `temurin@17`.
- **`node -v` must show 22 or newer.** If it shows an older one after `brew install node`, another Node comes first on `PATH` (`which -a node` lists them), usually from a version manager: switch the version there. `.nvmrc` names the version for managers that read it (with nvm: `nvm install`, then `nvm use`).

`JAVA_HOME` matters for Maven commands typed by hand: Homebrew's Maven otherwise uses Homebrew's newest Java. The scripts find JDK 17 themselves. Not in Git, so not on the second computer: `.env` and the profiles the gateway stores (`FT_PROFILE_DIR`).

## Layout

| Path | What |
|---|---|
| `apps/gateway` | Java 17 / Maven. Embeds Forge and translates its GUI interface to JSON over WebSocket (`/ws`); keeps players' settings under a code (`/profile`, plain HTTP, `ProfileRoutes`); serves the built web client at `/` and a test console at `/console/`. |
| `apps/web` | React + Vite + TypeScript client. |
| `packages/protocol` | TypeScript message types; the Java counterpart is `forgetable.gateway.protocol`. |
| `vendor/forge` | Forge as an unmodified git submodule, pinned to a release tag (currently 2.0.16, see `forge.version` in `apps/gateway/pom.xml`). |
| `decks/` | Sample decks as plain-text lists; the name shown is the first line `# <Name> - <format>` (without one: the file name), so names may repeat, file names not. Each needs its guide in both language files (`samples.guide.<file name>.plan`, `.cards`, `.tips`); a test checks that. Those in `decks/backup/` are not offered on the start page. |
| `scripts/` | `build-forge.sh` (install Forge into `~/.m2`; skipped if this submodule commit is installed already, `FT_FORGE_REBUILD=1` builds anyway), `dev.sh` (start gateway and web client on this machine), `host.sh` (host a game through a tunnel), `slowest-tests.mjs` (slowest gateway test classes and tests from the surefire reports; CI prints it after the gateway tests and shows it with the number of tests on the page of the run), `import-precons.mjs` (writes the preconstructed decks Forge does not ship, and the kind of each of Forge's, into the gateway's `precons.json`; commands in its head), `website.mjs` (texts and pictures for the page about Forge Table on softcapgames.com, into `docs/website/`), `website-reminder.mjs` (fails if a pull request adds something under *Added* in the changelog without looking at those texts, see `.github/workflows/website-texts.yml`), `changelog.mjs` (reads the changelog for both), `check-forge-release.sh` (is there a newer Forge release tag? GitHub runs it every day and opens an issue, see `.github/workflows/forge-release.yml`). |
| `planning/` | Plan, one file per phase, backlog, learnings (environment problems and workarounds). |

## Principles

- **Boundaries:** only Forge knows the rules. The gateway translates between Forge's GUI interface and JSON; the web client only displays what Forge offers. Each player gets a filtered view (no hidden cards of others), checked by `HiddenInfoTest`.
- **Protocol:** messages are defined in `packages/protocol` (TypeScript) and `forgetable.gateway.protocol` (Java). Shared fixtures (`packages/protocol/src/fixtures.ts`, regenerate with `npm run fixtures -w @forge-table/protocol`) keep both sides in step via contract tests.
- **Planning:** work happens in phases (`planning/phase-NNN-*.md`, index in `planning/plan.md`); changes are listed in `CHANGELOG.md`.

## Run gateway and web client by hand

`scripts/dev.sh` starts both. To try a fixed board instead of shuffled decks, start it with a scenario (`--scenario` without a name lists them all): the boards to play by hand are in `apps/gateway/src/test/resources/scenarios/try/`, the small ones the gateway tests start from in the folder above it:

```bash
cd forge-table && ./scripts/dev.sh --scenario dice-and-orb
```

Every game of that run then starts from the board (`FT_START_STATE`). The page starts it against the AI by itself, without deck or *Ready*, and shows the scenario's guide at the table (*Scenario* in the header opens it again); you sit in the file's `human` seat. After the game, *Start scenario* on the start page plays it again. (`dev.sh` sets `FT_SCENARIO_GUIDE=true` for this; without it, as for the screenshots, the board applies to rooms you create yourself.)

To choose the scenario in the browser and switch without a restart:

```bash
cd forge-table && ./scripts/dev.sh --scenarios
```

The last tile of the start page, across its whole width, lists the boards to play by hand (`scenarios/try/`), with a search and each file's steps; *Start* starts the board against the AI at once. At the table, *Another scenario …* in the guide opens the list again, and after the game *Try again* restarts the same board. The gateway reads the files each time, so an edited or new file shows without a restart. The boards of the gateway tests are not in the list; start those with `--scenario NAME`. A file for three or four players is left out too, because a scenario room has two seats. Other games in the same run stay normal. (`dev.sh` sets `FT_SCENARIO_DIR` for this; both options together start one scenario and offer the list as well.)

The seasonal look goes by the date; `?season=winter`, `?season=christmas` or `?season=newyear` behind the address shows another one, e.g. `http://localhost:5173/?season=newyear`.

The guide comes from the comment lines at the top of the file, before the first game line:

```
# Goal: Trample damage with several blockers and a double block.
# Try: 1. Attack with Colossal Dreadmaw.
#      2. The AI blocks with three creatures: split the damage.
# Expect: The trample excess goes to the AI; the arrows show who blocks whom.
```

A line without a label continues the one above; in *Try* a line starting with a number starts the next step. Older files without labels show their whole comment as the goal. A line `# Mode: momirBasic` (or `moJhoSto`) starts the scenario in that game mode, with its avatars; the state file cannot name them. The files in `scenarios/try/` are named `try-<group>-<topic>.txt`; the list in the browser shows a heading per group, which opens and closes like the deck groups, and the topic as the name (`try-combat-ninjutsu-fight` → *Combat*, *Ninjutsu fight*; a search opens every group). The groups: `cast` (casting and paying), `combat`, `permanent` (permanents that change, tokens, protection), `zone` (graveyard, library, exile, outside the game), `rules` (stack, triggers, state-based actions, turn structure, designations, ways to win), `table` (display and handling of the table) and `mode` (game modes); a new group needs its heading as `scenario.group.<group>` in `de.json` and `en.json`, and names without a group (the gateway tests' boards) stand under *Other*. They are for playing by hand only, no gateway test plays them, so they can hold a richer board than a test needs; the other files belong to gateway tests and stay as small as their test needs.

In two terminals instead:

```bash
# Terminal 1: gateway on port 8080 (first time: run ./scripts/build-forge.sh before, see the README)
cd forge-table/apps/gateway
mvn -q compile exec:exec@gateway

# Terminal 2: web client on port 5173
cd forge-table
npm install
npm run dev -w @forge-table/web
```

Then open **http://localhost:5173** (use `localhost`, not `127.0.0.1`: the gateway only accepts the origins in `FT_ALLOWED_ORIGINS`). A new `.txt` file in `decks/` appears in the deck dropdown after a restart of the dev server or a rebuild (`npm run build -w @forge-table/web`).

The web client connects to `/ws` on the host it was loaded from (`wss://` on https). The Vite dev server forwards `/ws` to the gateway on `127.0.0.1:8080`. `VITE_GATEWAY_URL` overrides this, `VITE_PING_INTERVAL_MS` sets the ping interval (default 15000); see `apps/web/.env.example`. To use a different gateway, e.g.:

```bash
cd forge-table
VITE_GATEWAY_URL=ws://192.168.1.20:8080/ws npm run dev -w @forge-table/web
```

(and add the client's origin to the gateway's `FT_ALLOWED_ORIGINS`).

The gateway also has a test console at http://localhost:8080/console/: press *Connect*, then send createRoom (AI), setDeck (red), setReady.

## Tests and style

```bash
# Everything that has to pass before a PR (formatting, lint, typecheck, web/protocol tests,
# contract and hidden-info tests); --full adds all gateway game tests
cd forge-table
./scripts/check.sh

# Gateway
cd forge-table/apps/gateway
mvn -q test

# Web client and protocol
cd forge-table
npm run typecheck
npm run lint
npm run format:check   # fix with: npm run format
npm test

# Playwright: two browsers play up to the first turn (smoke test), and the intro (starts gateway and web client itself;
# once: npx playwright install chromium)
cd forge-table/apps/web
npm run e2e
```

- **Tests:** gateway JUnit 5 (`cd apps/gateway && mvn -q test`, one class: `mvn -q test -Dtest=HiddenInfoTest`; the game tests use a fixed seed, but thread timing can still change the shuffle, so each test should pass with any draw; `-Dtest.seed=123` or `-Dtest.seed=random` tries others, where a failure may be the draw, not a bug), web and protocol Vitest (`npm test`), the Playwright smoke test and the test of the intro (`npm run e2e -w @forge-table/web`). CI (`.github/workflows/ci.yml`) runs all of them plus an AI-vs-AI game.
- **Intro:** `apps/web/public/softcap-splash.js` is an unchanged copy from [soft-cap-brand](https://github.com/enr-beck/soft-cap-brand); change it there first, then copy it. It stays away from controlled browsers (`navigator.webdriver`), so tests and screenshots do not see it. Whatever starts a game by itself waits for its end (`afterIntro` in `net/intro.ts`). The logo at the end of the start page, `apps/web/public/softcap-logo.svg`, is `logo/logo-dark.svg` from the same repository, also unchanged.
- **Style:** ESLint (`eslint.config.mjs`) and Prettier (`.prettierrc.json`) for web and protocol, Spotless with palantir-java-format for the gateway (`cd apps/gateway && mvn -q spotless:apply`), `.editorconfig` for everything; CI fails on violations. To skip the one-time reformats in `git blame`: `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## AI vs AI

One headless game between two decks:

```bash
cd forge-table/apps/gateway
mvn -q compile exec:exec@sim
# other decks:
mvn -q compile exec:exec@sim -Dsim.deck1=../../decks/backup/red-aggro.txt -Dsim.deck2=/path/to/my-deck.txt
# the same game again: use the seed the simulator printed (without it every game is random)
mvn -q compile exec:exec@sim -Dsim.seed=12345
# also write Forge's whole game log (JSON Lines, one entry per line)
mvn -q compile exec:exec@sim -Dsim.seed=12345 -Dsim.log=target/sim-game.jsonl
```

The same seed, decks and Forge version give the same game, entry for entry (checked by `AiVsAiDeterminismTest`), so two log files can be compared with `diff`. The log has one JSON object per line: first `"kind":"game"` (seed, deck names), then one `"kind":"log"` per entry of Forge's game log (`type` such as `TURN`, `LAND`, `STACK_ADD`, `COMBAT`, and Forge's English `message`), oldest first, last `"kind":"result"` (winner, turn, win condition, timeout). CI writes it for its AI-vs-AI game too (artifact `sim-game`). `AiVsAiGoldenTest` keeps such logs for a few seeds in `apps/gateway/src/test/resources/sim-golden/` and fails at the first line a game plays differently; after a Forge update or a deck change write them again with `mvn -q test -Dtest=AiVsAiGoldenTest -Dsim.golden.update=true` and look at the diff before committing. With a person at the table it does not hold, because people click at different moments; a bot that acts only when Forge waits for it does give the same game again (see *Fuzz test*).

## AI tournament

Forge's AI plays every deck of a folder against every other one. The result says which deck the AI plays best, not which deck is best.

```bash
cd forge-table/apps/gateway
# all sample decks, 10 games per pairing (3250 games), 4 processes with up to 1.5 GB of memory each
mvn -q compile exec:exec@tournament
# a smaller one: own folder with deck lists (*.txt), 2 games per pairing
mvn -q compile exec:exec@tournament -Dtour.decks=/path/to/decks -Dtour.games=2 -Dtour.out=target/tournament-small
# only the games of one deck (they count for the whole tournament later)
mvn -q compile exec:exec@tournament -Dtour.deck=izzet-ral-spells
# the same with a stronger AI for this deck only (Forge's AI profiles: Default, Hard, Hardest, ...; -Dtour.ai sets it for all)
mvn -q compile exec:exec@tournament -Dtour.deck=izzet-ral-spells -Dtour.deckAi=Hardest
```

The output folder (`-Dtour.out`, default `target/tournament`; `mvn clean` deletes it) gets `report.md` (ranking), `matrix.csv` (won:lost, row against column), `games-N.jsonl` (one line per game) and `worker-N.log`. Stopped with Ctrl+C, the same command plays on where it was; a higher `-Dtour.games` adds games, and after a deck change only that deck's games are played again. After a Forge update use a new folder. Games stopped after `FT_SIM_TIMEOUT_SECONDS` are listed as timeouts and do not count for the win rate. More processes (`-Dtour.jobs`) are faster, but the AI thinks within a time limit: on an overloaded machine it plays worse.

## Fuzz test

`FuzzTest` lets a seeded random bot play games against Forge's AI through the gateway, with random sample decks on both sides and a random AI level. Whenever Forge waits for it, the bot picks one of the options the gateway offers (enabled buttons, cards and players the selection lists, request answers within the stated limits). A game fails if it stalls, gets a protocol error, makes Forge report a crash ("Report a Crash" in the output), runs out of time or ends without `gameOver`.

Besides these constructed games it plays Commander games with 3 or 4 seats (two bots with Forge's commander precons, Forge's AI in the other seats; a bot that is out while the others play on is done) and Forge's puzzles (one bot, a random puzzle). A spectator watches every game. A game also fails if a bot gets a hidden card with a name or text, if the spectator gets a prompt, button or question, or if the spectator sees the name of a hand, library or face-down card (or another face) that a bot never saw for that card (with two bots that also catches a spectator who sees what only seat 0 may see, the seat the spectator feed is read from), a named card in the hand of a single bot, or another end of the game than the players.

Normal CI plays 3 constructed games, 1 Commander game and 2 puzzles with a fixed seed; a nightly workflow (`.github/workflows/fuzz.yml`, also startable by hand under *Actions*) plays 100, 10 and 30 with a new seed each night and uploads failed games as the artifact `fuzz-failures`.

```bash
cd apps/gateway
# the 3 games of normal CI
mvn -q test -Dtest=FuzzTest
# more games, a new run seed (printed as "FUZZ seed ..."); a long run needs a longer JVM limit
mvn -q test -Dtest=FuzzTest -Dfuzz.games=50 -Dfuzz.commanderGames=5 -Dfuzz.puzzleGames=20 -Dfuzz.seed=random -Dsurefire.timeout=7200 2>&1 | grep -a "^FUZZ"
# only Commander games (or only puzzles: -Dfuzz.puzzleGames=…)
mvn -q test -Dtest=FuzzTest -Dfuzz.games=0 -Dfuzz.puzzleGames=0 -Dfuzz.commanderGames=5 -Dfuzz.seed=random 2>&1 | grep -a "^FUZZ"
# exactly one game again: the command each failure prints, e.g.
mvn -q test -Dtest=FuzzTest -Dfuzz.gameSeed=804312428 -Dfuzz.botSeed=16115356 -Dfuzz.deck=bant-battleship-ramp.txt -Dfuzz.aiDeck=rakdos-gev-lizards.txt -Dfuzz.aiLevel=normal
```

Other limits (defaults in `FuzzSettings`): `-Dfuzz.gameSeconds=240` (time per game), `-Dfuzz.maxTurns=30` (the bot concedes after this turn), `-Dfuzz.commanderTurns=16` (the same with 3 or 4 players, where every player's turn counts), `-Dfuzz.maxPermanents=150` (the bot concedes once a player has more permanents, outcome `boardLimit`), `-Dfuzz.stallSeconds=15` (silence that counts as a stall), `-Dfuzz.largeBoardStallSeconds=180` (the same after the gateway's warning of a huge board; the game gets this much more time too), `-Dfuzz.quietMillis=50` (silence before the bot decides; the nightly run uses 100). A failed game is written to `apps/gateway/target/fuzz/fuzz-<gameSeed>-<botSeed>.jsonl` (Commander and puzzles: `fuzz-commander-…`, `fuzz-puzzle-…`; the second bot's connection in `…-seat1.jsonl`, the spectator's in `…-spectator.jsonl`): a first line with seeds, decks, outcome and the repeat command, then every message in order (the bot's own as `_sent`), then the bot's decisions (`_decision`). `target/fuzz/summary.txt` lists every game of the run. The same seeds give the same constructed game (`FuzzRepeatTest`; in Commander two bots and several AI players act at the same time, so a repeat command gives the same decks but not always the same game), as long as the Forge version, the decks and the Java version are the same (CI uses Java 17). For that the fuzz games use Forge's AI profiles without the Monte Carlo search, whose result depends on how fast the machine is (`FuzzAiProfiles`); the AI plays a little weaker there than in real games.

## Bot run with the sample decks

A bot plays the sample decks against the AI through a real gateway, choosing at random among what Forge offers, and reports hangs, exceptions, refused replies, questions without a possible answer and hidden cards that show. Worth a run after a Forge update or a change to questions, prompts or clicks; it is not part of the tests or CI (about 45 s per game).

```bash
cd forge-table/apps/gateway
# one game with each deck
mvn -q test-compile exec:exec@bot-run 2>&1 | grep -E '^(GAME|  FOUND|        |COVERED|DONE)'
# some decks, seeds 5 to 8 (even seeds: against a harmless deck, so the game gets long)
mvn -q test-compile exec:exec@bot-run -Dbot.decks=izzet-ral-spells,golgari-feaster-demons -Dbot.seed=5 -Dbot.games=4 2>&1 | grep -E '^(GAME|  FOUND|        |COVERED|DONE)'
```

`TOO_LONG` (conceded after turn 40) is no error. `TO CHECK` needs a look: most opposing hand cards were revealed by an effect. Games with findings leave all messages (`.jsonl`) and the output (`.log`) in `apps/gateway/target/bot-run/`. Faster: several runs at the same time with different decks (2 GB of memory each).

## Add a sample deck

The sample decks are the `decks/*.txt` files (not `decks/backup/`); each needs a play style in `apps/web/src/decks/sampleStyles.ts` and a guide in `apps/web/src/i18n/en.json` and `de.json` (`samples.guide.<id>.plan|cards|tips`). Card names in guides (also those of the precon decks in `i18n/preconGuides/`: Forge's decks by name, the decks of `precons.json` that Forge does not ship as `<name> [<set>]`; a test checks that every deck has one) are marked as `[[Name]]` or `[[shown text|Name]]` (`apps/web/src/decks/cardMentions.ts`); the client shows the card on hover. Claude does this with the skill `add-sample-deck` from a deck list; its helper also works by hand:

```bash
cd forge-table
# Forge's verdict (formats, unknown cards, colours), similar sample decks, the cards' texts
.claude/skills/add-sample-deck/sample-deck.sh check /path/to/list.txt
# write decks/<id>.txt in the common pattern
.claude/skills/add-sample-deck/sample-deck.sh add /path/to/list.txt mono-white-ethereal-auras Standard "https://…"
# header, guide texts, README count; 2 bot games; Forge's AI against all other sample decks (3 games each)
.claude/skills/add-sample-deck/sample-deck.sh verify mono-white-ethereal-auras
.claude/skills/add-sample-deck/sample-deck.sh play mono-white-ethereal-auras
.claude/skills/add-sample-deck/sample-deck.sh winrate mono-white-ethereal-auras
```

## Replay a draft

The seed is shown after the last pick (**Copy**), before that it is hidden, because anybody could look up the packs with it. In sealed it stays hidden, because players choose freely whom they play and how often, so no match is surely the last one; to open the same pools again, the host has to type a seed of their own: the same set and seed give every seat the same pool (there is no pick log). For a cube the same list counts as the same set, and the pick log holds the dealt cards themselves. The same seed with the same set and number of seats gives the same packs and the same AI picks – also on another computer with the same Forge version. What people picked is not random, so after the draft **Download pick log** saves a JSON file with seed, set, seats and every pick. Replay it with:

```bash
cd forge-table/apps/gateway
mvn -q compile exec:exec@draft-replay -Ddraft.log=/path/to/draft-FDN-3F2A09C1D4E5B677.json 2>&1 | tail -60
```

It rebuilds the draft from the seed, applies the human picks, checks that every pick (the AI's too) comes out the same ("Replay: identical") and prints each seat's pool.

In the browser, **Replay a draft** on the start page does the same through the gateway (`replayDraft` → `draftReplay`, phase 015) and shows every pack pick by pick; see [How to play](playing.md).
