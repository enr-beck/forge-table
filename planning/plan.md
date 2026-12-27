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
| 005 | [phase-005-rooms.md](phase-005-rooms.md) | Human vs human: lobby with room code, deck import as text list, reconnect, Playwright smoke test | done |
| 006 | [phase-006-hosting.md](phase-006-hosting.md) | Hosting: friends play remotely through a Cloudflare Quick Tunnel on the owner's machine | done |
| 007 | [phase-007-combat-targets-mana.md](phase-007-combat-targets-mana.md) | Combat display, target arrows, selectable/playable highlights, mana payment | done |
| 008 | [phase-008-ux-drag-drop.md](phase-008-ux-drag-drop.md) | UX: drag & drop to play and target, choice menu at the card, Forge auto-pass/stops and auto-pay | done |
| 009 | [phase-009-card-images.md](phase-009-card-images.md) | Card images from Scryfall through a caching gateway proxy, text fallback, large preview | done |
| 010 | [phase-010-draft.md](phase-010-draft.md) | Reproducible booster draft with friends and AI drafters (seed + pick log), deck building from the pool, play the drafted decks | done |
| 011 | [phase-011-backgrounds.md](phase-011-backgrounds.md) | Table backgrounds in the players' deck colours (the opponent's only as far as seen) | done |
| 012 | [phase-012-sealed-bo3.md](phase-012-sealed-bo3.md) | Sealed pools, best-of-three matches with sideboarding, standings for draft and sealed pods | done |
| 013 | [phase-013-stabilise.md](phase-013-stabilise.md) | Stabilise for release 0.1.0: lint and format checks, flaky tests, small bugs, release prep | done |
| 014 | [phase-014-combat-damage.md](phase-014-combat-damage.md) | Combat damage with trample or several blockers: refuse splits the rules do not allow | done |
| 015 | [phase-015-draft-replay.md](phase-015-draft-replay.md) | Replay a downloaded draft pick log in the browser, pick by pick with packs and pools | done |
| 016 | [phase-016-deck-editor.md](phase-016-deck-editor.md) | Deck management: saved decks in the browser, editor with Forge card search and format legality | done |
| 017 | [phase-017-lethal-damage.md](phase-017-lethal-damage.md) | Damage split dialog: show the lethal damage per creature and start with Forge's automatic split | done |
| 018 | [phase-018-auto-yield.md](phase-018-auto-yield.md) | Auto-yield: Forge passes by itself for a chosen ability of a card | done |
| 019 | [phase-019-pass-stack.md](phase-019-pass-stack.md) | Pass until the stack is empty | done |
| 020 | [phase-020-ai-tips.md](phase-020-ai-tips.md) | Tips: Forge's AI shows what it would play in your place | done |
| 021 | [phase-021-table-without-side-bar.md](phase-021-table-without-side-bar.md) | Table without the side bar: phases in the middle, prompt at the bottom right, stack only when needed, priority mark | done |
| 022 | [phase-022-library-choices.md](phase-022-library-choices.md) | Cards chosen from the library are shown and can be clicked | done |
| 023 | [phase-023-choice-search.md](phase-023-choice-search.md) | Search field for long choice lists (e.g. "choose a land card name") | done |
| 024 | [phase-024-deck-format-filter.md](phase-024-deck-format-filter.md) | My decks: the formats each deck is legal in, filter by format | done |
| 025 | [phase-025-keyword-explanations.md](phase-025-keyword-explanations.md) | The card preview at the table explains the card's keywords | in progress |
| 026 | [phase-026-scry.md](phase-026-scry.md) | Scry: only the looked-at cards, each to the top or the bottom of the library | done |
| 027 | [phase-027-background-styles.md](phase-027-background-styles.md) | Backgrounds in four more styles (woodblock print, pixel art, old map, stained glass), brightness slider | done |
| 028 | [phase-028-more-background-styles.md](phase-028-more-background-styles.md) | Three more background styles (star chart, paper cut, illuminated manuscript), mana symbols in every style, previews instead of the list | done |
| 029 | [phase-029-mulligan-hand.md](phase-029-mulligan-hand.md) | Opening hand large in the middle of the table at the mulligan, choosing the bottom cards there too | done |
| 030 | [phase-030-sim-game-log.md](phase-030-sim-game-log.md) | AI-vs-AI simulator writes the game log (JSONL); test that the same seed plays the same game | done |
| 031 | [phase-031-seed-regression-tests.md](phase-031-seed-regression-tests.md) | Regression tests from seeds: AI-vs-AI games compared with checked-in game logs | in progress |
| 032 | [phase-032-bot-run.md](phase-032-bot-run.md) | A bot plays all sample decks against the AI and reports errors; fix what it finds | done |
| 033 | [phase-033-precon-decks.md](phase-033-precon-decks.md) | Forge's preconstructed decks for the player and the AI | in progress |
| 034 | [phase-034-scenario-tests.md](phase-034-scenario-tests.md) | Scenario tests: gateway games that start from a Forge game state, one test per decision | in progress |
| 035 | [phase-035-deck-color-filter.md](phase-035-deck-color-filter.md) | Filter My decks and Forge's decks by colour | done |
| 036 | [phase-036-game-log.md](phase-036-game-log.md) | Game log at the table: Forge's log, filtered per player, in a panel to show and hide | in progress |
| 037 | [phase-037-fuzz-bot.md](phase-037-fuzz-bot.md) | Seeded fuzzing bot: many bot-vs-AI games through the protocol, reports crashes and stalls | done |
| 038 | [phase-038-deck-legality-reasons.md](phase-038-deck-legality-reasons.md) | Why a deck is not legal in a format; sample decks with colours and formats; decks checked while typing | in progress |
| 039 | [phase-039-commander.md](phase-039-commander.md) | Commander for two players: game mode per room, commander precons only there, commander damage and tax | in progress |
| 040 | [phase-040-brawl.md](phase-040-brawl.md) | Brawl for two players: third room mode, Forge's Brawl check and card pool, AI deck built by Forge | in progress |
| 041 | [phase-041-deck-cards.md](phase-041-deck-cards.md) | View a deck's cards from the deck selection: images by card type, with copies | done |
| 042 | [phase-042-ai-tournament.md](phase-042-ai-tournament.md) | AI tournament: every sample deck against every other one, AI vs AI, with win rates | in progress |
| 043 | [phase-043-oathbreaker-tiny-leaders.md](phase-043-oathbreaker-tiny-leaders.md) | Oathbreaker and Tiny Leaders for two players: two more room modes with Forge's rules, Signature Spell section, AI deck built by Forge | in progress |
| 044 | [phase-044-deck-guides.md](phase-044-deck-guides.md) | Notes on own decks; guides on how to play Forge's Commander decks | done |
| 045 | [phase-045-small-ui.md](phase-045-small-ui.md) | Favourite decks, dragging the card itself, choosable card backs shown like sleeves | done |
| 046 | [phase-046-test-game-fixes.md](phase-046-test-game-fixes.md) | Fixes from a test game: ability words, emblems, explore questions show the card, trigger order setting, larger life totals | in progress |
| 047 | [phase-047-first-friend-game.md](phase-047-first-friend-game.md) | Feedback from the first game with a friend: skip a card for the turn, drag targets from Forge, deck in the room, notices, backgrounds per player | in progress |
| 048 | [phase-048-card-overlay-table-actions.md](phase-048-card-overlay-table-actions.md) | Card overlay on right-click, draw offer, sorting the hand by dragging | in progress |
| 049 | [phase-049-sounds.md](phase-049-sounds.md) | Sounds for game events: your turn, Forge waiting for you, draws, damage, countered spells, win and lose; tab title in the background | in progress |
| 050 | [phase-050-commander-multiplayer.md](phase-050-commander-multiplayer.md) | Commander, Brawl and Oathbreaker with 3–4 players: 2–4 seats chosen by the host, AI for empty seats, table with up to three opponents, defender choice when attacking | done |
| 051 | [phase-051-spectators.md](phase-051-spectators.md) | Spectators: watch a room with its invite code, only what every player may see | done |
| 052 | [phase-052-multi-set-draft.md](phase-052-multi-set-draft.md) | Drafts and sealed with a set per pack round, chosen by the host or drawn at random from the seed | done |
| 053 | [phase-053-puzzles.md](phase-053-puzzles.md) | Forge's puzzles: a fixed board against the AI with a goal Forge enforces, chosen from a list on the start page | done |
| 054 | [phase-054-game-state.md](phase-054-game-state.md) | More game state at the table: other face of double-faced and own face-down cards, flip symbol, player counters, day/night, storm, extra turn | in progress |
| 055 | [phase-055-forge-look.md](phase-055-forge-look.md) | Look "Forge": warm palette, embossed buttons, dialogs with close cross and gilded title, start page with landscape, deck panel and tiles | in progress |
| 056 | [phase-056-table-details.md](phase-056-table-details.md) | Table details: current card text in the overlay, colour and land type choices with symbols, dice rolls and Chaos Orb flips, coin flip banner fix | done |
| 057 | [phase-057-faster-ci.md](phase-057-faster-ci.md) | Faster CI: shorter gateway tests (fuzz quiet time, scenarios instead of whole games), Forge modules cached | done |
| 058 | [phase-058-card-ratings.md](phase-058-card-ratings.md) | Card ratings in draft and sealed: Forge's pick score on pack and pool cards (setting, off by default), sort by colour or score | done |
| 059 | [phase-059-scenario-guides.md](phase-059-scenario-guides.md) | Test scenarios for playing by hand: quick start from `dev.sh --scenario`, guide (goal, steps, expectation) at the table, 21 `try-*` boards | in progress |
| 060 | [phase-060-rarity-and-pick-tip.md](phase-060-rarity-and-pick-tip.md) | Set code in the rarity's colour on text cards; Forge's pick tip (its AI's top 3 for your pack, counting your picks) in drafts | done |
| 061 | [phase-061-suggest-deck.md](phase-061-suggest-deck.md) | Suggest deck: the deck Forge's AI would build from your draft or sealed pool, filled into the deck builder | in progress |
| 062 | [phase-062-lazy-card-scripts.md](phase-062-lazy-card-scripts.md) | Faster gateway start: lazy card scripts measured and rejected (they break the card search and random AI decks), Forge's unused deck generator data left out instead | done |
| 063 | [phase-063-more-settings.md](phase-063-more-settings.md) | Seven settings pages, more options for backgrounds, card backs, waiting times, sounds, animations; export and import | in progress |
| 064 | [phase-064-movable-panels.md](phase-064-movable-panels.md) | Movable panels: game log, stack, scenario guide and Forge's question dialogs, positions remembered in the browser | in progress |
| 065 | [phase-065-profile-code.md](phase-065-profile-code.md) | Settings and decks kept on the gateway under a personal code, so they survive a new address and reach other devices | in progress |
| 066 | [phase-066-scenario-list.md](phase-066-scenario-list.md) | Choose a test scenario in the browser (`dev.sh --scenarios`); boards to play by hand in their own folder, eight new ones | in progress |
| 067 | [phase-067-art-card-frames.md](phase-067-art-card-frames.md) | "Cards show: only the artwork" like a printed card: proportions of a full image, frame in Forge's colours (gold, hybrid split, land mana), half-transparent bars | in progress |
| 068 | [phase-068-exiled-with.md](phase-068-exiled-with.md) | Cards a permanent holds in exile (Banisher Priest, Oblivion Ring) lie as a copy behind it | in progress |
| 069 | [phase-069-drawn-cards.md](phase-069-drawn-cards.md) | Drawn cards fly from the library into the hand, shown large on the way; hand cards dropped between two others | in progress |
| 070 | [phase-070-deck-editor-cards.md](phase-070-deck-editor-cards.md) | Deck editor: search results above, the deck below as cards in columns by mana value; search fixed for the formats with a commander | in progress |
| 071 | [phase-071-deck-statistics.md](phase-071-deck-statistics.md) | Wins and losses per deck, against friends and the AI, kept under the personal code | in progress |
| 072 | [phase-072-board-limit.md](phase-072-board-limit.md) | A huge board ends the game in a draw, after a warning, before it takes the gateway down (`FT_MAX_PERMANENTS`) | in progress |
| 073 | [phase-073-momir-basic.md](phase-073-momir-basic.md) | Momir Basic and MoJhoSto: Forge builds 60 basic lands for everybody, avatars make random creatures, Equipment and spells; 2 to 4 players | in progress |
| 074 | [phase-074-cube-draft.md](phase-074-cube-draft.md) | Draft and sealed from a cube: own card lists pasted in the lobby, or the cubes that come with Forge | in progress |
| 075 | [phase-075-deck-analysis.md](phase-075-deck-analysis.md) | Decks from links, deck analysis and Commander bracket, three more formats to check against | in progress |
| 076 | [phase-076-fewer-clicks.md](phase-076-fewer-clicks.md) | Fewer clicks at the table: "Always yes / no" for "you may" abilities, pass until a phase of a certain player, a whole pile attacks | in progress |
| 077 | [phase-077-deck-search-filters.md](phase-077-deck-search-filters.md) | Deck editor: filter bar with buttons for colours, mana value, type, rarity and keywords that write Forge's search shortcuts | in progress |
| 078 | [phase-078-better-drafts.md](phase-078-better-drafts.md) | Better drafts: Forge's AI sideboards between games, random sets from a theme, reprint sets | in progress |
| 079 | [phase-079-commander-suggestions.md](phase-079-commander-suggestions.md) | Deck editor: cards often played with the deck's commander, from Forge's data, as a button in the card search | in progress |
| 080 | [phase-080-tutorial.md](phase-080-tutorial.md) | Tutorial for new players: Forge's practice game with a tour of the table and a note beside each step | in progress |
| 081 | [phase-081-german-card-names.md](phase-081-german-card-names.md) | German card names from Forge on cards, in lists and texts, and in the card search | in progress |
| 082 | [phase-082-winter-look.md](phase-082-winter-look.md) | Seasonal look by date: snow in winter, a garland over Christmas, fireworks at New Year; three card back symbols | in progress |
| 083 | [phase-083-edhrec-suggestions.md](phase-083-edhrec-suggestions.md) | Deck editor: suggestions from EDHREC for commanders Forge has no data for | in progress |
| 084 | [phase-084-more-precons.md](phase-084-more-precons.md) | 205 preconstructed decks Forge does not ship, all deck lists in groups, set symbols | in progress |
| 085 | [phase-085-precon-guides.md](phase-085-precon-guides.md) | How to play the preconstructed decks: guides for the 205 Forge does not ship and Forge's own | in progress |
| 086 | [phase-086-commander-in-deck-choice.md](phase-086-commander-in-deck-choice.md) | Deck choice names the commander; every deck list shows an artwork per deck, own decks choose theirs | in progress |
| 087 | [phase-087-hidden-card-ids.md](phase-087-hidden-card-ids.md) | Face-down cards carry a substitute number instead of their real id for everybody who may not identify them | in progress |
| 088 | [phase-088-split-server.md](phase-088-split-server.md) | The gateway's large server classes split into plain ones, behaviour unchanged | done |
| 089 | [phase-089-split-forge-translation.md](phase-089-split-forge-translation.md) | Translation between Forge and the protocol split into plain classes, behaviour unchanged | done |

Phase files from 005 on are created when the phase starts. Ideas without a start date (timers, spectators, fixed tunnel address, deck management, Commander, …) live unnumbered in [backlog.md](backlog.md).

## Hosting (input for phase 006)
Memory need: the gateway JVM loads all Forge card scripts at start-up and runs with `-Xmx2g` so far; plan about 1.5–2.5 GB RAM for the JVM plus some per running game. The web client is static files behind the reverse proxy. Needed in any case: TLS reverse proxy with WebSocket forwarding, `FT_*` settings including the real origin.

- **Ruled out (2026-12-18):** the owner's existing Hetzner server (used for another project) has 1 vCPU / 1 GB RAM – too small for Forge, even with swap or a smaller heap.
- **Option A – owner's own machine + tunnel** (Tailscale or Cloudflare Tunnel): no cost, fits "friends only"; the machine must be running while playing. Proposed as the start.
- **Option B – separate small cloud server with ≥ 4 GB RAM** (e.g. Hetzner): proposed for permanent use once the group plays regularly; keeps forge-table apart from other projects.
- **Option C – rescale the existing server to ≥ 4 GB** ("CPU and RAM only" keeps the disk, so it can be scaled back): possible, but both projects then share resources and the other project has a short downtime.
- **Open:** the owner picks A/B/C at the start of phase 006. Not measured yet: the smallest heap that still works (try lower `-Xmx` before choosing a server size).
