# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - unreleased

First release.

### Added
- `npm run lint` (ESLint) and `npm run format:check` (Prettier) for web client and protocol, both checked in CI; `npm run format` formats. For the gateway: `mvn -q spotless:check` / `spotless:apply`. `.editorconfig` for all files.
- Common counter names are translated (German: *Betäubung*, *Ladung* …); all others show as Forge names them.
- Sealed (phase 012): a pod can be a sealed event instead of a booster draft – everyone opens six boosters of the set and builds a deck from them (same deck builder, *Suggest lands*, pairing). Forge's boosters; the same set and seed give every seat the same pool again. AI seats build with Forge's sealed deck builder. Start page button *Open a sealed event*; the host can switch the format in the lobby.
- Best of three for draft and sealed matches (phase 012, default; the host can choose single games): Forge's match of up to three games. After each game the result shows the match score and *Next game*; between games a sideboard dialog lets you swap cards between deck and sideboard, which also holds 10 of each basic land (Forge checks the deck). *Concede* gives up the game, *Leave match* the match. Every match starts with the deck as built.
- Standings for draft and sealed pods: finished matches and a table of matches and games won and lost, in the deck builder.
- Protocol version 15: `createDraft` / `configureDraft` with `format` and `bestOf`; `draft` with `format`, `bestOf`, `results`, `standings`; `gameOver.match` (game number, best of, games won, match over, match winner; null for single games); request kind `sideboard`; client action `nextGame`.
- The AI opponent has a name that fits its deck: a random legendary creature or planeswalker in the deck's colours (e.g. *Krenko (AI)* for red) instead of *AI*. AI drafters keep *AI 1*, *AI 2* ….
- Cards in your hand get larger when you point at them, and their neighbours move aside. Setting *Enlarge hand cards*: 0 to 100 % (default 50 %, remembered by the browser).
- Phase stops are icons instead of dots: coloured by kind of phase when the stop is on, grey when off. Both main phases share the sun; each combat step has its own symbol.
- While you declare blockers, drag a creature onto an attacker to block it. Clicking still works.
- Life changes are animated: a large red *-3* or green *+2* pops up next to the life total of the player it happens to, for you and the opponent (damage, life loss, life paid and life gain).
- Forge's yes/no questions (pay 2 life for an untapped land, play first, keep the hand …) are shown in the middle of the table instead of the side bar. Protocol version 14: `buttons.question`.
- Settings popup (*Settings* in the header) with all settings: *Auto mana usage* and the auto-pass settings (until now in the prompt box), *Card images*, *Backgrounds* and the language (until now in the header). Nothing is passed automatically while it is open.
- Setting *Side bar* (left or right, remembered by the browser): the edge of the table with turn, stack, stops and prompt. It is now on the left by default (was on the right).
- Setting *End my main phase when I can't play anything else* (on by default, remembered by the browser): your main phase ends after one second once the stack is empty and Forge finds nothing more you could play or activate, even with a stop set there. Main phase 1 ends only after you clicked a card in it, main phase 2 once you have done anything this turn. Anything you do stops the wait, and after *Undo* it waits for you. Protocol version 13: `buttons.autoEndMain`.
- Setting *Auto-pass when I can't respond* (on by default, remembered by the browser): when something is on the stack and Forge finds nothing you could cast or activate, priority is passed after one second instead of asking for *OK*. Anything you do stops the wait, and after *Undo* it waits for you. With an empty stack nothing changes. Protocol version 11: `buttons.autoPass`.
- Setting *Auto mana usage* above the *Pass until end of turn* button (on by default, remembered by the browser): the mana for your spells and abilities is paid at once the way Forge's *Auto* button does it, without asking. Off = Forge's payment prompt as before. Optional costs while something resolves (echo, "unless you pay" …) and Phyrexian mana are always asked. Protocol version 10: `buttons.autoPay`.
- Backgrounds in the deck colours (phase 011): each half of the table shows a landscape per colour of its player's deck. Your own colours are there from the start, the opponent's appear as their cards show them. Setting *Backgrounds* in the header (on by default, remembered by the browser). Protocol version 12: `PlayerState.colors`.
- Booster draft (phase 010): up to 8 seats, people and Forge AI drafters. One player opens a draft and shares its code; the host chooses set, seats and seed and starts. Picking in lockstep (packs move on when everyone has picked), the pack sorted by rarity (rarest first), seats bar with who is still picking, your picks below the pack (copies of a card shown once with ×2, ×3 …). Afterwards a deck builder (pool → deck and sideboard, basic lands; Forge checks the 40-card minimum) and pairing: play an AI drafter at once, or a friend when you both choose each other; after the match back to the draft.
- Deck builder: **Suggest lands** asks Forge for basic lands that match the mana costs of the chosen cards (Forge's own suggestion from its desktop deck editor). Protocol version 9: `suggestLands` / `suggestedLands`.
- Reproducible drafts: the seed (16 hex digits, shown with a copy button) fixes the packs and every AI pick for the same set and seat count. **Download pick log** saves seed, set, seats and every pick as JSON; `mvn -q compile exec:exec@draft-replay -Ddraft.log=FILE` replays it and checks it pick by pick.
- Draft seats survive a lost connection or reload; the host can let the AI pick for an absent player until they return. Optional pick timer.
- Gateway settings `FT_DRAFT_DEFAULT_SET` (default `FDN`), `FT_DRAFT_DEFAULT_SEATS` (8), `FT_DRAFT_PICK_TIMER_SECONDS` (0 = off), `FT_MAX_DRAFTS` (4).
- Protocol version 8: client messages `getDraftSets`, `createDraft`, `configureDraft`, `joinDraft`, `resumeDraft`, `leaveDraft`, `startDraft`, `draftPick`, `handToAi`, `submitDraftDeck`, `chooseOpponent`; server messages `draftSets`, `draftJoined`, `draft`, `draftPack`, `draftPool`, `draftLog`. Drafted matches use the existing room messages.
- Card images (phase 009): cards on the table, in hand, in dialogs and on the stack (small picture of the source card) show the real card image. The gateway fetches images from Scryfall, keeps them in a disk cache shared by all players and serves them at `/img/<id>` on its own origin, so the browser never talks to Scryfall. Text cards remain the fallback (images off, no image known, still loading, download failed). Hidden and face-down cards show forge-table's own card back. Badges (damage, counters, combat, tapped, summoning sick) sit over the art box and stay level on tapped cards; current power/toughness and loyalty get a badge of their own.
- Large card preview: hovering or focusing a card (or clicking a card that has no action) shows it large next to the table – the full image, or the text card when there is no image.
- Setting *Card images* in the header (on by default, remembered by the browser) switches back to text cards.
- Gateway settings `FT_IMAGES_ENABLED`, `FT_IMAGE_CACHE_DIR` (default `~/.forge-table/image-cache`), `FT_SCRYFALL_MIN_INTERVAL_MS`, `FT_IMAGE_TIMEOUT_SECONDS`, `FT_IMAGE_MAX_BYTES`, `FT_IMAGE_RETRY_SECONDS`.
- Protocol version 7: `CardState.imageKey` and `StackItemState.imageKey` (opaque image id, null when hidden, face down or images are off).
- Start page: a *sample deck* dropdown above your deck list and above the AI deck list offers every `decks/*.txt` file. Picking one replaces the list, which stays editable; the browser still remembers your last deck.
- 26 sample decks `decks/standard-*.txt`: one Standard best-of-one list per colour combination (metagame of December 2026, source link in each file).
- Fewer clicks at the table (phase 008): drag a playable hand card onto your battlefield to play it, or onto a card or a player to play it with that target (sent only if Forge then offers exactly that target, otherwise Forge's normal target prompt stays). Clicking still works everywhere.
- When Forge asks which ability of a card to play (land or cycling, MDFC side, adventure …), the options open as a small menu right at the card instead of a dialog.
- Phase stops: a panel in the side bar sets where Forge stops for you with an empty stack, per phase for your turn and the opponent's. Default: your own main phases only; stored in the browser. Forge still stops whenever you must decide something or the stack is not empty. New button *Pass until end of turn*.
- Protocol version 6: `ChooseRequest.sourceId` (the card an ability choice is about), client actions `setPhaseStops` and `passUntilEndOfTurn`, list `PHASES`. The gateway forwards stops and passing to Forge's yield system (`YieldUpdate.SkipPhase`, `SetAutoPassUntilEndOfTurn`).
- `scripts/dev.sh` starts gateway and web client together for playing or developing on one machine; Ctrl+C stops both. It and `scripts/host.sh` now find JDK 17+ and Maven by themselves in the usual places.
- Seeds for repeating games: `-Dsim.seed=…` for the AI-vs-AI simulator (same seed and decks = same game) and `-Dtest.seed=…` for the gateway's game tests (same shuffles). Without one the seed is random; it is always printed, and a failed test prints the command to repeat it. The gateway server itself has no seed.
- Gateway tests `AbilityChoiceTest` and `PhaseStopsTest` (games against the AI, transcripts in `apps/gateway/target/`).
- Combat, targets and mana payment at the table (phase 007): the web client marks the cards and players Forge accepts a click on, the cards playable now, and during payment the usable mana sources and what *Auto* would tap. Arrows show stack targets, targets being picked, attackers and blockers; attacking/blocking cards get a badge. The cost being paid is shown with mana symbols; the damage split dialog shows its source card; reveals (nothing to choose) show the cards with only OK.
- Protocol version 4: server message `selection` (Forge's `setSelection`, resent on resume), `GameState.combat`, `StackItemState.targets`, `EntityRef` kind `"stack"`, client action `selectStackItem`. The gateway switches on Forge's highlight preferences (actionable cards, auto-tap preview) in memory.
- Gateway test game with an active bot that plays cards, targets, pays and attacks; tests fail after 5 s without a server message and print Forge's thread stacks.
- Hosting (phase 006): `scripts/host.sh` lets friends play from home through a Cloudflare Quick Tunnel to the owner's machine. It builds everything, opens the tunnel, starts the gateway with the tunnel address as allowed origin, prints the address and reports when it is reachable; Ctrl+C stops tunnel and gateway.
- The gateway serves the built web client at `/` (setting `FT_WEB_DIR`, default `../web/dist`), so page and WebSocket share one port and origin.
- Rooms (phase 005): play a friend in the browser. Create a room, share the six-character invite code, the friend joins; both check their deck in the lobby and get ready. The game against the AI runs through a room too.
- Reconnect: each seat has a session token (kept per browser tab, stored only as SHA-256 on the gateway). After a lost connection or a page reload the client resumes its seat and gets state, prompt, buttons and open questions again; the opponent sees "disconnected". A player who does not come back within `FT_RECONNECT_GRACE_SECONDS` concedes.
- Protocol version 3: `createRoom`, `joinRoom`, `resume`, `setDeck`, `setReady`, `leaveRoom` and `joined`, `room`, `deckResult`.
- Gateway limits: rate limit per connection, heartbeat timeout, maximum number of rooms, removal of idle lobbies and finished rooms. Settings `FT_RECONNECT_GRACE_SECONDS`, `FT_RATE_LIMIT_PER_SECOND`, `FT_RATE_LIMIT_BURST`, `FT_HEARTBEAT_TIMEOUT_SECONDS`, `FT_MAX_ROOMS`, `FT_ROOM_IDLE_TIMEOUT_SECONDS`, `FT_ROOM_FINISHED_TTL_SECONDS`, and a test that keeps `Config` and `.env.example` in sync.
- Gateway tests for two humans in one room (hidden information for both, reconnect, concede, grace period) and for rooms, codes, tokens and limits.
- Playwright smoke test (`npm run e2e -w @forge-table/web`) and CI job `e2e`: two browsers create/join a room and play up to the first turn.
- Web client (phase 004): play a whole game against the Forge AI in the browser. Start page with name and deck lists, game table (players, battlefield, hand, graveyard/exile, stack, turn and phase, mana pool), text cards with card backs for hidden cards, prompt bar with Forge's buttons, dialogs for every request kind, game-over screen, undo and concede, German/English language switch.
- Web client settings `VITE_GATEWAY_URL` and `VITE_PING_INTERVAL_MS` (`apps/web/.env.example`).
- Gateway (phase 003): WebSocket endpoint `/ws` speaking the JSON protocol (version 2); one human plays against the Forge AI. Reuses Forge's `ProtocolGuiGame` with an own JSON transport; game state is a per-player filtered snapshot of Forge's `GameView`.
- Protocol types in `packages/protocol` with typed fixtures shared by the TypeScript and Java contract tests.
- Test console page served by the gateway at `/`.
- End-to-end test playing a full game through the gateway, and a hidden-information test.
- `ci-watch` skill (`.claude/skills/ci-watch/`) that waits for the CI run of the current commit and prints a compact result.
- Settings `FT_HOST`, `FT_PORT`, `FT_ALLOWED_ORIGINS`, `FT_MAX_MESSAGE_BYTES`, `FT_REPLY_TIMEOUT_SECONDS`, `FT_AI_DECK`.

- Monorepo scaffold: `apps/gateway` (Java 17, Maven), `apps/web` (React + Vite + TypeScript), `packages/protocol`, Forge as git submodule in `vendor/forge`.
- `scripts/build-forge.sh` to install the required Forge modules into the local Maven repository.
- Headless Forge bootstrap (`HeadlessGuiBase`, `ForgeBootstrap`) and plain-text deck lists (`DeckText`, `ForgeDecks`).
- `AiVsAiMain`: runs one AI-vs-AI constructed game without a GUI and prints the result.
- Protocol version contract test between TypeScript and Java.
- GitHub Actions CI for gateway and web.

### Changed
- New table layout: the whole game fits the window without scrolling. Creatures face each other in the middle, lands (left) and other permanents (right) stand behind them, your hand peeks in from the bottom edge and rises under the pointer, the opponent's card backs hang in at the top. Library, graveyard and exile are small piles, life totals sit next to the names at the left edge, and Forge's prompt with its buttons is at the bottom right below stack and stops. Equal cards share a pile, attachments lie behind their host, and cards shrink when a row gets full. The mana pool shows only colours with floating mana, poison only when there is some.
- The test console moved from `/` to `/console/`.
- The web client connects to `/ws` on its own host by default (`wss://` on https); the Vite dev server forwards `/ws` to the gateway. `VITE_GATEWAY_URL` is only an override now.
- Forge is pinned to its latest release tag `forge-2.0.16` instead of a `master` commit (`forge.version` 2.0.16). `scripts/build-forge.sh` reads the version from the tagged POM. The gateway sends no `state` before Forge has assigned the seat its player (Forge 2.0.16 pushes the game view once earlier). Requests that only exist after 2.0.16 (`confirmWithCards`, planar dice result) are no longer mapped.
- `PROTOCOL_VERSION` is 15. `startVsAi` is removed: use `createRoom` with `opponent: "ai"`, then `setDeck` and `setReady`.
- *New game* in the web client leaves the room instead of opening a new connection; a dropped connection no longer ends the game.

### Removed
- The web client's own *Undo* button. It duplicated Forge's second button, which reads *Undo (n)* exactly when Forge can undo (priority, undoable last action); at any other time the own button did nothing. The protocol action `undo` stays.

### Fixed
- With trample, all damage could go to the player although the blocker had not got lethal damage; with two blockers it could even go to the player without trample. Such splits are now refused, and the dialog says which creature needs how much.
- Damage (or counters) divided among several targets could be split so that one target got nothing, although the card says at least one each. Such a split is now refused and can be corrected.
- A click on a card that lies face down in exile for you (an opponent's foretold card, for example) was refused with `unknown_card` instead of reaching Forge.
- Declaring blockers: a creature you click as a blocker is shown as blocking (badge, blue arrow) at once. Until now nothing was visible before *OK*, so it looked as if the click did nothing, and a second click took the block back. The opponent still sees your blocks only once they are confirmed.
- The large card preview stayed open when the clicked card moved away (in the deck builder, for example).
- After a click, the large card preview opened again for the card that moved under the resting pointer (the next pack in a draft, for example) and covered part of the cards. It now waits until the mouse moves. While the large image loads, the preview shows the text card instead of a black area.
- A target chosen by dragging a spell onto it could be taken over by the next spell played within 10 seconds, without asking. It is now forgotten with your next action.
- Downloads of card images from Scryfall could follow each other faster than `FT_SCRYFALL_MIN_INTERVAL_MS` allows when several were waiting. The interval now always holds.
- Clicks beside an open ability menu were carried out after the menu was cancelled (*OK* ended the phase, for example). They are now ignored.
- A click that came right after a prompt appeared could fail with `ConcurrentModificationException` and leave the game waiting: Forge's game thread, its GUI thread and the gateway's click thread could prepare the state for the browser at the same time. Clicks now wait until the prompt is fully shown, and Forge continues only after the click is handled. A click counts only for the prompt that was open when it arrived: a click that arrives while Forge is busy is ignored instead of answering the next prompt. In the web client a second click on *OK* within 0.3 s is ignored too, so a double click never confirms two prompts. *Cancel* without an open prompt still ends auto-pass at once. On `action_failed` the gateway now prints the stack trace to its log.
- Forge stopped in every phase of every turn and waited for *OK* (up to 13 clicks per turn): the gateway never told Forge which phases to skip. Now the phase stops above apply.
- Badges on cards (attacking, blocking, tapped, summoning sick, damage, counters) covered a line of card text; they now sit in their own strip at the bottom edge of the card, shown only when there is a badge.
- Each land needed one and each spell two needless "choose ability" dialogs: a single ability is now chosen at once, like Forge's desktop client.
- A reveal (Forge's `getChoices` with min/max -1) was sent as an unanswerable choice and hung the game until the reply timeout; it is now sent as min 0 / max 0.
- Every permanent showed "Loyalty 0": Forge fills loyalty for all cards on the battlefield; the gateway now sends it only for planeswalkers.
- A message sent to a WebSocket that had just dropped could throw a checked `IOException` (from Javalin) into Forge's game thread and end the game.
- Run the AI-vs-AI simulation with `mvn exec:exec@sim` (was `exec:exec`).
- Project documentation and planning are English only.
