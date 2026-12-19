# forge-table

Play card games with your friends in the browser, using the open-source [Forge](https://github.com/Card-Forge/forge) rules engine.
forge-table is meant for private groups of friends, not as a public service.

> **Status:** early (0.1.0, unreleased). You can play a whole game in the browser against the Forge AI or against a friend (rooms with invite codes, reconnect), also from other computers through a Cloudflare tunnel. You can also draft a set together. Cards show their images from Scryfall, or text. Roadmap: `planning/plan.md`, ideas: `planning/backlog.md`.

## Layout

| Path | What |
|---|---|
| `apps/gateway` | Java 17 / Maven. Embeds Forge and translates its GUI interface to JSON over WebSocket (`/ws`); serves the built web client at `/` and a test console at `/console/`. |
| `apps/web` | React + Vite + TypeScript client. |
| `packages/protocol` | TypeScript message types; the Java counterpart is `forgetable.gateway.protocol`. |
| `vendor/forge` | Forge as an unmodified git submodule, pinned to a release tag (currently 2.0.16, see `forge.version` in `apps/gateway/pom.xml`). |
| `decks/` | Sample decks as plain-text lists. |
| `scripts/` | `build-forge.sh` (install Forge into `~/.m2`), `dev.sh` (start gateway and web client on this machine), `host.sh` (host a game through a tunnel). |
| `planning/` | Plan, one file per phase, backlog, learnings (environment problems and workarounds). |

## Requirements

- JDK 17 or newer (Forge targets Java 17), Maven 3.9+
- Node.js 22+
- Network access to Maven Central and the npm registry
- About 3 GB free RAM while playing: the gateway loads all of Forge's card data and runs with `-Xmx2g`.
- On Windows: run the `scripts/*.sh` and the commands below in **Git Bash**, with JDK 17 first on `PATH` (an older Java before it breaks the build; see `planning/learnings.md`).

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
# the same game again: use the seed the simulator printed (without it every game is random)
mvn -q compile exec:exec@sim -Dsim.seed=12345

# 4. Gateway: then open http://localhost:8080/console/ (test console), press Connect,
#    then send createRoom (AI), setDeck (red), setReady
mvn -q compile exec:exec@gateway

# 5. Web client and protocol: install, typecheck, lint, formatting, unit tests
cd ../..
npm install
npm run typecheck
npm run lint
npm run format:check   # fix with: npm run format
npm test
#    to play: see "Play in the browser" below

# 6. Smoke test: two browsers play up to the first turn (starts gateway and web client itself;
#    once: npx playwright install chromium)
cd apps/web
npm run e2e
```

Deck lists use one card per line: `4 Lightning Bolt`, `4x Lightning Bolt` or `Lightning Bolt`. A trailing `(SET) 123` is ignored, `#` starts a comment, a `Sideboard` line starts the sideboard.

## Play in the browser

Two programs have to run: the gateway (Java, runs Forge) and the web client (Vite dev server). One script starts both and stops them with Ctrl+C (first time: run `./scripts/build-forge.sh` and `npm install` before, see above):

```bash
cd forge-table
./scripts/dev.sh
```

It finds JDK 17+ and Maven by itself in the usual places. Or start them by hand in two terminals:

```bash
# Terminal 1: gateway on port 8080 (first time: run ./scripts/build-forge.sh before, see above)
cd forge-table/apps/gateway
mvn -q compile exec:exec@gateway

# Terminal 2: web client on port 5173
cd forge-table
npm install
npm run dev -w @forge-table/web
```

Then open **http://localhost:5173** (use `localhost`, not `127.0.0.1`: the gateway only accepts the origins in `FT_ALLOWED_ORIGINS`). The badge at the top right must say "Connected". Enter your name and keep or change the deck list (prefilled with `decks/red-aggro.txt`; the browser remembers your last deck). The **sample deck** dropdown above the list (and above the AI deck list) fills in any deck from `decks/`; you can still edit the list or paste your own. A new `.txt` file in `decks/` appears in the dropdown after a rebuild (`npm run build -w @forge-table/web`) or a restart of the dev server. Then:

- **Play vs AI:** optionally give the AI a deck of its own, press **Play vs AI**. The game starts as soon as the gateway has accepted your deck. The AI is named after a random legendary creature or planeswalker in its deck's colours, e.g. *Krenko (AI)*.
- **Play with a friend:** press **Create room**. The lobby shows a six-character invite code; send it to your friend. Your friend enters it under **Invite code** and presses **Join**. Each of you checks the deck (**Use this deck**, the gateway reports unknown card names) and presses **Ready**; the game starts when both are ready.

To try it alone, open the second player in a second browser window or tab: each tab keeps its own seat.

Friends on other computers: see **Host a game for friends** below.

**Lost connection:** the client reconnects by itself and takes its seat back (state, prompt and open questions come back). During a game the seat is kept for `FT_RECONNECT_GRACE_SECONDS` (default 120 s); if the player is not back by then, Forge concedes for them. Reloading the page also keeps the seat.

How to play:
- The table: the opponent's half on top, yours below. Creatures stand next to the middle, lands (left) and other permanents (right) behind them; equal cards share a pile. Your hand is at the bottom edge; the card you point at is enlarged (*Settings*: by how much). Library, graveyard and exile are small piles; click graveyard or exile to see the cards.
- When a player's life total changes, the difference (red *-3*, green *+2*) pops up next to it for a moment.
- The side bar (turn, stack, stops, prompt) is on the left; *Settings* can move it to the right. The box at its bottom shows Forge's prompt and its two buttons (e.g. *OK* / *End Turn*).
- Click cards to play them, attack, block, pick targets or discard; click a player's name badge to target that player. The client sends every click to Forge, which decides what it means.
- **Drag & drop** (mouse): drag a card with a green frame from your hand onto your battlefield to play it. Drop it on a card or a player's name badge instead to play it with that target: if Forge then asks for a target and offers exactly that one, it is picked for you; otherwise Forge's normal prompt appears. A drag that ends elsewhere does nothing.
- **Blocking:** when the opponent attacks, Forge asks for blockers. Drag one of your creatures with a green frame onto the attacker it should block, or click the attacker and then your creature; a blue arrow shows the block. Click the creature again (while its attacker is selected) to take the block back; *OK* confirms. The opponent sees your blocks only after *OK*.
- When a card can be used in more than one way (play the land or cycle it, one side or the other …), Forge's options open as a small menu right at the card; *Cancel* or Escape closes it when Forge allows that.
- **Stops** (side bar): the icons (coloured = on, grey = off) set where Forge stops for you while the stack is empty, for your turn (*You*) and the opponent's (*Opp.*). Default: only your own main phases. Forge still stops whenever you have to decide something (attackers, blockers, targets) or something is on the stack. The settings are kept in your browser.
- **Pass until end of turn** (bottom of the side bar) lets Forge pass for you until the turn ends; Forge's *Cancel* button stops it early.
- **Settings** (header) opens a popup with the settings below, *Card images*, *Backgrounds*, *Enlarge hand cards*, the edge for the *Side bar* and the language. The browser remembers them; nothing is passed automatically while the popup is open.
- **Auto mana usage** (settings, on by default): Forge chooses the lands for your spells and abilities and pays at once. Switch it off to choose yourself; *Auto* then still pays with one click. Optional costs (echo, "unless you pay" …) and Phyrexian mana are always asked. If Forge tapped the wrong land, use *Undo* while it is offered.
- **Auto-pass when I can't respond** (settings, on by default): when something is on the stack and Forge finds nothing you could cast or activate, it resolves after one second without asking. Click anything during that second to stop it; after *Undo* it waits for you. The opponent can tell from the timing that you had no response – switch it off to hide that.
- **End my main phase when I can't play anything else** (settings, on by default): when the stack is empty and Forge finds nothing more you could play or activate, your main phase ends after one second, even with a stop set there. Main phase 1 ends only after you clicked a card in it (so you always see your draw first), main phase 2 once you have done anything since your upkeep, such as ending main phase 1. Forge still asks for attackers. Same rules as above: anything you do stops it, and after *Undo* it waits for you.
- Click a mana symbol in your mana pool to spend floating mana.
- Forge's yes/no questions (keep the hand, pay 2 life for an untapped land …) appear in the middle of the table.
- Other questions (choices, numbers, ordering, damage split) open as dialogs. With trample, each blocker needs lethal damage before the player can get any; otherwise the dialog stays open and names the creature.
- When Forge can undo your last action (e.g. tapping a land), its second button reads *Undo*; *Concede* asks first.
- After the game, *New game* leaves the room and returns to the start page.

Card images:
- Cards show their real image (from Scryfall, fetched and cached by the gateway); until an image has loaded, or when there is none, the card is shown as text. Hidden and face-down cards show forge-table's own card back.
- Hover over a card (or focus it with the keyboard) to see it large; cards without an action of their own (e.g. in a dialog) also open the preview on click.
- **Card images** in the settings switches images off and back on; the browser remembers the choice. The gateway can switch them off for everybody with `FT_IMAGES_ENABLED=false`.

Backgrounds:
- Each half of the table shows landscapes in its player's deck colours: plains, island, swamp, mountain, forest, side by side for several colours.
- The opponent's half starts neutral and shows a colour only after you have seen a card of that colour from them (or a land that makes it).
- **Backgrounds** in the settings switches them off and back on; the browser remembers the choice.

What the colours mean (all of it comes from Forge; the client only shows it):
- **Green frame:** a card you can play or use right now. While paying mana: the mana sources you can tap; **light green** = what *Auto* would tap.
- **Blue frame:** a card, player or stack item Forge accepts a click on now (targets, blockers, cards to discard).
- **Pink frame:** chosen so far (targets picked, the player being attacked).
- **Arrows:** orange = a spell or ability on the stack and its targets; pink = targets picked while casting; red = attacker → defender; blue = blocker → attacker. Attacking and blocking cards carry a badge.
- While paying, the prompt box shows the cost with mana symbols.

The web client connects to `/ws` on the host it was loaded from (`wss://` on https). The Vite dev server forwards `/ws` to the gateway on `127.0.0.1:8080`. `VITE_GATEWAY_URL` overrides this, `VITE_PING_INTERVAL_MS` sets the ping interval (default 15000); see `apps/web/.env.example`. To use a different gateway, e.g.:

```bash
cd forge-table
VITE_GATEWAY_URL=ws://192.168.1.20:8080/ws npm run dev -w @forge-table/web
```

(and add the client's origin to the gateway's `FT_ALLOWED_ORIGINS`).

## Play a draft or sealed

A booster draft for up to 8 seats: people and Forge AI drafters open packs of one set, pick a card, pass the rest, and play the decks they built. **Sealed** works the same way without the picking: everyone opens six boosters of the set and builds a deck from them.

1. One player presses **Open a draft** on the start page and becomes the **host**. The lobby shows the draft's six-character code; friends enter it under **Draft code** and press **Join draft**.
2. The host picks the **format** (booster draft or sealed; **Open a sealed event** on the start page starts with sealed), the **matches** (best of three, the default, or a single game), the **set**, the number of **seats** (2–8) and the **seed** (or **New random seed**), then **Start draft**. Seats nobody took become AI players. In sealed the pod goes straight to step 4.
3. Pick by clicking a card (the pack is sorted by rarity, rarest first). The packs move on when *everyone* has picked (the bar above the pack shows who is still picking); after each pack the direction changes (left, right, left), as in Forge. AI drafters pick at once.
4. After the last pick: **Build your deck**. Click cards to move them between deck and sideboard, add basic lands (**Suggest lands** lets Forge fill them in, matching the mana costs of your cards; you can still change the numbers), **Use this deck** (Forge checks it: at least 40 cards). Then choose an opponent: an AI drafter starts a match at once with its Forge-built deck; with a friend the match starts when you both chose each other (**Play** / **Accept**). After the match, **Back to the draft** for the next one.
5. **Best of three:** after each game the result shows the match score. **Next game** starts the next game once both players pressed it; first you can change your deck: click cards to move them between deck and sideboard, which also holds 10 of each basic land (**Play with this deck**; Forge checks the deck and asks again if it does not fit). Who plays first in the next game is Forge's question to the loser. **Concede** gives up only the current game; **Leave match** (or leaving the room, or not coming back in time after losing the connection) gives up the whole match. Every match starts with the deck you built, not the one you sideboarded to.
6. **Standings:** the deck builder lists the finished matches and a table with matches and games won and lost, best first.

**Lost connection:** the draft keeps your seat and picks; the page takes it back by itself (also after a reload). Until you are back, the draft waits for your pick – or the host presses **Let the AI pick**, and Forge's AI picks for you until you return. **Leave draft** hands your seat to the AI for good. An optional pick timer (`FT_DRAFT_PICK_TIMER_SECONDS`, off by default) lets the AI pick for anybody who takes too long.

**Replay a draft:** the seed is shown during the whole draft (**Copy**). In sealed, the same set and seed give every seat the same pool again (there is no pick log). The same seed with the same set and number of seats gives the same packs and the same AI picks – also on another computer with the same Forge version. What people picked is not random, so after the draft **Download pick log** saves a JSON file with seed, set, seats and every pick. Replay it with:

```bash
cd forge-table/apps/gateway
mvn -q compile exec:exec@draft-replay -Ddraft.log=/path/to/draft-FDN-3F2A09C1D4E5B677.json 2>&1 | tail -60
```

It rebuilds the draft from the seed, applies the human picks, checks that every pick (the AI's too) comes out the same ("Replay: identical") and prints each seat's pool.

## Host a game for friends

Your friends play in their browser from home; your computer runs Forge. A free [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) makes it reachable: no account, no router settings, your machine is not opened to the network (the gateway keeps listening on `127.0.0.1`).

Once: install [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/), and run `./scripts/build-forge.sh` (see above). Then, in Git Bash with `npm`, `mvn`, JDK 17 and `cloudflared` on `PATH`:

```bash
cd forge-table
./scripts/host.sh
```

The script builds the web client and the gateway, opens the tunnel, starts the gateway (it now also serves the web client, page and WebSocket on port 8080) and prints an address like `https://some-random-words.trycloudflare.com`. Send it to your friends; you play at the same address or at http://localhost:8080. Create a room and send the invite code as well.

- The address is new on **every** start.
- Your computer must stay on and the script running while you play. **Ctrl+C** stops tunnel and gateway.
- Anyone with the address reaches the start page, but only someone with the invite code gets into your room.
- A new address needs a few minutes (so far 2 to 7) before it works. The script prints it at once and then reports **"reachable now"**; until then the browser shows "not found".

## Configuration

The gateway reads environment variables with the prefix `FT_`; see `.env.example` for all settings and defaults. The web client reads `VITE_*` variables; see `apps/web/.env.example`.

Card images (phase 009):

| Setting | Default | Meaning |
|---|---|---|
| `FT_IMAGES_ENABLED` | `true` | `false` = no images for anybody; the clients show text cards. |
| `FT_IMAGE_CACHE_DIR` | `~/.forge-table/image-cache` | Where downloaded images are kept (`~` = your home directory). Safe to delete. |
| `FT_SCRYFALL_MIN_INTERVAL_MS` | `100` | Least time between two requests to Scryfall (Scryfall asks for 50–100 ms). |
| `FT_IMAGE_TIMEOUT_SECONDS` | `15` | Timeout for connecting to Scryfall and per image. |
| `FT_IMAGE_MAX_BYTES` | `2000000` | Largest image accepted from Scryfall. |
| `FT_IMAGE_RETRY_SECONDS` | `600` | An image that failed to download is not tried again before this. |

Booster draft (phase 010):

| Setting | Default | Meaning |
|---|---|---|
| `FT_DRAFT_DEFAULT_SET` | `FDN` | Set a new draft starts with (Forge edition code); the host can choose another. |
| `FT_DRAFT_DEFAULT_SEATS` | `8` | Seats a new draft starts with (2–8); seats nobody takes become AI drafters. |
| `FT_DRAFT_PICK_TIMER_SECONDS` | `0` | Seconds per pick before Forge's AI picks for a player; `0` = no timer. |
| `FT_MAX_DRAFTS` | `4` | Most drafts at the same time. |

Each image is downloaded once and then served from the cache to every player. The gateway only fetches images of cards it has itself sent in a game state (no open proxy).

## Troubleshooting

| Problem | Fix |
|---|---|
| `Could not find artifact forge:forge:pom:${revision}` or other missing `forge:*` artifacts | Run `./scripts/build-forge.sh` (again after every submodule update). |
| Compile errors in the gateway after a Forge update | `mvn -q clean test`: without `clean`, Maven keeps classes built against the old Forge. |
| The badge never says "Connected" | Open `http://localhost:5173`, not `127.0.0.1`, or add your origin to `FT_ALLOWED_ORIGINS`. Is the gateway running? |
| Port 8080 still in use after stopping the gateway (Windows) | Stopping Maven leaves the gateway's `java.exe` running. PowerShell: `Get-NetTCPConnection -LocalPort 8080 -State Listen \| % { Stop-Process -Id $_.OwningProcess }` |
| The tunnel address shows "not found" | A new address needs a few minutes; wait for "reachable now". |
| Draft: "No free seat in a draft with this code" | The code is wrong, or the draft has already started (nobody can join a running draft). |
| Best of three: *Next game* does nothing | The next game starts when both players pressed *Next game* ("Waiting for the other player …"). If the opponent has left, the match is over. |
| Sideboard dialog comes back with an error | Forge did not accept the deck (e.g. fewer than 40 cards); move cards back into the deck. |
| Draft replay says "DIFFERENT" | The log was made with another Forge version (packs and AI picks come from Forge's data and code). Replay with the Forge version of the draft. |
| Card images missing (text cards only) | Is **Card images** in the settings switched on, and `FT_IMAGES_ENABLED` not `false`? Can the gateway's machine reach `api.scryfall.com` (proxy, firewall)? Is `FT_IMAGE_CACHE_DIR` writable? The gateway log says "Card image … not available" with the reason; a failed image is retried after `FT_IMAGE_RETRY_SECONDS`. |

More environment problems with cause and workaround: `planning/learnings.md`.

## Development

- **Boundaries:** only Forge knows the rules. The gateway translates between Forge's GUI interface and JSON; the web client only displays what Forge offers. Each player gets a filtered view (no hidden cards of others), checked by `HiddenInfoTest`.
- **Protocol:** messages are defined in `packages/protocol` (TypeScript) and `forgetable.gateway.protocol` (Java). Shared fixtures (`packages/protocol/src/fixtures.ts`, regenerate with `npm run fixtures -w @forge-table/protocol`) keep both sides in step via contract tests.
- **Tests:** gateway JUnit 5 (`cd apps/gateway && mvn -q test`, one class: `mvn -q test -Dtest=HiddenInfoTest`; the game tests always use the same shuffles; `-Dtest.seed=123` or `-Dtest.seed=random` tries others, where a bot may lose before it draws what its test needs), web and protocol Vitest (`npm test`), one Playwright smoke test (`npm run e2e -w @forge-table/web`). CI (`.github/workflows/ci.yml`) runs all of them plus an AI-vs-AI game.
- **Style:** ESLint (`eslint.config.mjs`) and Prettier (`.prettierrc.json`) for web and protocol, Spotless with palantir-java-format for the gateway (`cd apps/gateway && mvn -q spotless:apply`), `.editorconfig` for everything; CI fails on violations. To skip the one-time reformats in `git blame`: `git config blame.ignoreRevsFile .git-blame-ignore-revs`.
- **Planning:** work happens in phases (`planning/phase-NNN-*.md`, index in `planning/plan.md`); changes are listed in `CHANGELOG.md`.

## Licence

GPL-3.0-or-later, because forge-table embeds Forge (GPL-3.0). See `LICENSE`.

## Fan content notice

forge-table is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. It is not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
forge-table ships no card images. The gateway fetches card images from [Scryfall](https://scryfall.com) at run time and caches them locally on the hosting machine; cards are shown as text from Forge's card data when images are off or unavailable. Card images are shown whole, not cropped or altered: the artist name and copyright line stay visible (Scryfall's image guidelines). Card images and data courtesy of Scryfall; forge-table is not produced by or endorsed by Scryfall.
