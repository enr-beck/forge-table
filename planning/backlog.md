# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Current card text in the card overlay** (phase 048 out of scope): the overlay shows the printed text (`CardState.text`); Forge's current text with abilities gained or lost during the game (`CardView.getText()`) would be an additive field, protocol change, and needs a check for hidden information.
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **More tips from the AI** (phase 020): attacks, blocks, mulligan, targets of the suggested play, answers to the stack. Each needs its own question to Forge's AI (`AiAttackController`, `AiBlockController`, …) and a new check that the game stays unchanged and nothing hidden shows (`AiTipsTest`); an answer to the stack depends on what the opponent may hold more than a main phase does.
- [ ] **Reasons for the tip "play nothing"** (owner, phase 020): say why, card by card, e.g. "Grizzly Bears: wait for main phase 2" or "Shock: no good target". Forge has no reasons in words, only a keyword per checked card (`AiPlayDecision`: `WaitForMain2`, `WaitForCombat`, `CantAfford`, `TargetingFailed`, `WouldDestroyLegend`, …). The result of the AI does not carry it, so the gateway would ask for each hand card (`AiController.canPlaySa`, public; not tried yet), inside the same `GameMemento` as the tip. Often the keyword is only `CantPlayAi`: then keep the general text. Not worth it for "play this card": there it is almost always just `WillPlay`.
- [ ] **Guides for Forge's other preconstructed decks** (owner, phase 044): the 505 decks have only a short English description from Forge; plan, key cards and tips as for the Commander decks.
- [ ] **Explain technical terms in the deck guides** (owner, phase 044): words such as cascade, morph or annihilator mostly stand there without an explanation. Open: a short explanation in the text, or a hint on the word when pointing at or tapping it (the card preview already has Forge's keyword explanations, phase 025, `KeywordState`).
- [ ] **More of Forge's decks for the AI** (owner, phase 033): quest opponents' decks (`quest/duels`, `quest/challenges`; Forge reads them only through a loaded quest, `DeckProxy.getAllQuestEventAndChallenges()`) and Forge's random decks (colour, theme, archetype; `RandomDeckGenerator`).
- [ ] **Link keywords to the Comprehensive Rules** (owner, 2026-12-19): Forge's card scripts carry no rule numbers, but almost every keyword has its own section in the Comprehensive Rules (702.x, e.g. Flying = 702.9, Kicker = 702.33). A small table keyword → section would let the keyword list (phase 025, `KeywordState`) link to the rule; the links need the *Card overlay on right-click*, because the hover preview closes when the pointer leaves the card. Keyword only, without cost or amount: today `KeywordState.title` has them filled in ("Ward {2}"), so either send Forge's bare keyword name too (additive field, protocol change) or strip it in the client. Open: where the table lives (gateway or client), which rules URL to link (the official text is one long TXT/PDF without anchors per section; a site with per-rule anchors may be better), and how to keep the numbers current when Wizards renumbers. Optional later: the official rulings per card from Scryfall (`/cards/{id}/rulings`), fetched through the gateway like the images and cached.

- [ ] **Dice rolls and "flip onto the battlefield"** (Forge survey, 2026-12-19; coin flips done 2026-12-20): Forge's `GameEventRollDie` carries sides and result but not who rolled, and no Forge GUI shows it beyond the log; `showFlipOntoBattlefield` (*Chaos Orb*) comes from `GameEventFlipOntoBattlefield`. Both could be shown like the coin (`JsonGuiRemote.sendCoinFlips`) if wanted.
- [ ] **More game modes from Forge** (Forge survey, 2026-12-19; Commander with 3–4 seats has its own entry): Forge's `GameType` also has Two-Headed Giant, Planechase, Archenemy, Vanguard, Momir Basic and Gauntlet; drafts also as Winston or Commander draft. Commander for two players exists since phase 039 (command zone, tax, damage display), Brawl since phase 040, Oathbreaker and Tiny Leaders since phase 043; most of the others can reuse it.
**B. Gateway & protocol**
- [ ] **Explicit "reply accepted" message** (phase 004): the reply lifecycle relies on `invalid_reply` arriving before the next request. Only if dialogs flicker.
- [ ] **Stop `HostedMatch` on room removal** (phase 005): only needed if rooms are ever removed while a game is running.
- [ ] **State the minimum per target in `Distribute`** (phase 037): for Forge's `assignGenericAmount` with "at least one each" the gateway refuses amounts below 1 (`least` in `RequestMapper.distribute`), but the request does not say so; the client can only learn it from `invalid_reply`. Additive field `least`, protocol change.
- [ ] **A land just tapped for mana stays marked as clickable** (phase 037, nightly fuzz run 2026-12-20): while paying, the `selection` after a click on a land can still list that land in `actionableIds` and `autoTapIds`, although the `state` before it says tapped (Stormcarved Coast, Breeding Pool). Clicking it again does nothing. The gateway passes on Forge's list (`PlayerControllerHuman.getActionableCards`, filled on the GUI thread while the game thread taps); whether it is only that timing is not checked.
- [ ] **Huge boards can exhaust the gateway's memory** (sample deck *Bant Tokens*, 2026-12-20): Doubling Season, Felidar Retreat, Stable Wormhole and Oko make tokens grow exponentially in long games. In its AI-vs-AI win-rate run (84 games, 1.5 GB per worker) Forge itself failed twice: `OutOfMemoryError` while copying cards (`CardCopyService.getLKICopy`) and `StackOverflowError` in `ReplacementHandler.getReplacementList`; 3 more games timed out. The gateway shares 2 GB (`-Xmx2g`) among all games, so one such game could take down every table. Open: measure memory per game with this deck, then a larger heap, a per-game limit (e.g. concede/draw when the card count passes a threshold), or keep the deck out of the AI's random choice.

**C. Hosting & operations**
- [ ] **Fixed address / own domain** (plan, phase 006 out of scope): named Cloudflare tunnel instead of a new `trycloudflare.com` address on every start.
- [ ] **Permanent server** (plan → *Hosting*, options B/C): ≥ 4 GB RAM; measure the smallest working `-Xmx` first.
- [ ] **Access password on top of invite codes** (phase 006 out of scope).

**D. Tests & quality**
- [ ] **Play a whole game through the tunnel with friends** (phases 007, 008): manual check of drag & drop, stops and auto-pass over a real connection.
- [ ] **Generate the last two README screenshots** (owner; after phase 020): all pictures in `docs/images/` except `draft` and `deck-builder` come from fixed boards since phase 046 (`apps/web/e2e/doc-images.ts`, skill `browser-check`). Open: scenes for these two, and a comparison that shows which views changed. The draft needs: a way to seed the server (today only tests and simulator use `GameSeed`; one generator per JVM is fine for a single game), fixed game steps, repeatable draft boosters and AI picks (not checked yet), no random or animated parts in the client. Before each photo the script checks that the expected cards are on the table and otherwise fails, because a Forge update or changed deck list can change the game; then pick another seed. Card images from the local cache, so it runs on the owner's machine, not in CI. Seed rather than recorded gateway messages: recordings lack new protocol fields. Afterwards shorten the screenshot rule in `CLAUDE.md` section 9 to: run it, look at the changed images, commit.

## Done and discarded
- **Drafts with several sets** (owner) → Phase 052: set mode one set / a set per round (host) / random (three different sets drawn from the seed, everyone opens the same set in a round, owner 2026-12-20); sealed opens two boosters of each round's set; the lobby shows the drawn sets with *Draw new sets*. Not built: a random draw per booster (Forge's chaos draft) and limiting the random pool (e.g. by years).
- **Puzzle mode** (Forge survey) → Phase 053: Forge's puzzles from `res/puzzle` (without the two HumanControl ones), list with search, difficulty filter and solved marks in the browser, one player against Forge's AI, goal and turn limit enforced by Forge's goal card.
- **Format filter for long choice lists** (owner) → 2026-12-20, without a phase: `format` in the `choose` request for card-name lists (`ChoiceFormat`: first of Standard, Pioneer, Modern, Legacy, Vintage in which the player's own deck is legal, Forge's `GameFormat.getFilterRules`), checkbox in `ChooseDialog`, names listed twice once (Forge reads only the name). The alternative "host sets a format for the room" was not needed.
- **More game state at the table** (Forge survey) → Phase 054: other face of double-faced cards and of your own face-down cards in preview and overlay, flip symbol, player counters, day/night, storm count, extra turn. Monarch, initiative, city's blessing and speed are Forge effect cards in the command zone and already show in its pile.
- **Sounds for game events** (owner) → Phase 049: Forge's events for draw, damage and countered spells (`gameEvents`), turn, attention and win/lose from the existing messages, Web Audio, setting with volume.
- **Card overlay on right-click** (owner) and **Small table actions Forge offers** (Forge survey) → Phase 048: overlay with image, rules text and keywords; draw offer; sorting the hand by dragging. "Attack with all" was already built in phase 046 (protocol 39). A stale open copy of **Drag the card itself, not a copy** (done in phase 045) was removed.
- **Spectators** (plan) → Phase 051.
- **Coin flips** (Forge survey) → 2026-12-20, without a phase: message `coinFlip` from Forge's `GameEventFlipCoin` (ProtocolGuiGame packs game events for remote clients and never calls `showCoinFlip`, so `Seat` picks the flips out of `handleGameEvents`); the coin spins at the table (`CoinFlip.tsx`). Dice rolls stay open.
- **Commander with more than two players** (plan, phase 007 out of scope) → Phase 050.
- **Favourite decks**, **Drag the card itself, not a copy**, **Several card backs** (owner) → Phase 045.
- **Brawl** (owner, from *More game modes from Forge*) → Phase 040: third room mode with Forge's Brawl rules and card pool, AI deck built by Forge.
- **Oathbreaker, Tiny Leaders** (owner, from *More game modes from Forge*) → Phase 043: two more room modes with Forge's rules, `Signature Spell` deck section, AI deck built by Forge.
- **Game log** (Forge survey) → Phase 036: Forge's log per player, filtered with Forge's visibility, panel at the table.
- **Commander for two players** (owner, Forge survey) → Phase 039: game mode per room, Commander section in deck lists, commander precons only in Commander, commander casts and damage at the table.
- **Forge's preconstructed decks** (owner) → Phase 033: quest and commander precons for the player and the AI, searchable, with Forge's formats.
- **Best of three can get stuck** and **Concede after reconnect without a winner** (phases 020, 025) → 2026-12-19, without a phase: a concede ran Forge's end of the game on the seat's thread while the game thread was still playing, and "next game" started the next game while the old game thread was still finishing. One `InputGate` per room now holds both back until the game thread waits; the winner comes from Forge's outcome. See `planning/learnings/gateway-tests.md`.
- **More background styles** (owner, after phase 027) → Phase 028: star chart, paper cut, illuminated manuscript, previews in the settings.
- **Background graphics in different styles, adjustable brightness** (owner) → Phase 027.
- **Filter saved decks by format** (owner) → Phase 024: chips with the legal formats per deck, filter above the list, same Forge checks as the editor.
- **Search in long choice lists** (owner) → Phase 023: search field in `ChooseDialog` from 15 options, names starting with the text first, at most 100 matches drawn. Format filter and duplicate names stay open (*Format filter for long choice lists*).
- **Explain keyword abilities in the card preview** (owner) → Phase 025.
- **AI level** (owner) → 2026-12-19, without a phase: Forge's profiles `Default`, `Hard` and `Hardest` on the start page (`AiLevels`). Not offered: `Cautious`, `Reckless` and `Experimental`, which are play styles, not levels; Forge has nothing easier than `Default`.
- **Start page for wide monitors** (owner) → 2026-12-19, without a phase: two columns from 64rem, three from 100rem.
- **Cards picked from the library cannot be clicked** (phase 021) → Phase 022: the offered cards are shown in the middle of the table, only to the player who chooses.
- **Table without the side bar** (owner) → Phase 021.
- **Tips from the AI** (owner) → Phase 020: *Tip* button for the own main phase; attacks, blocks, mulligan, targets and answers stay open (*More tips from the AI*).
- **First upkeep can still stop** (phase 008) → discarded, no change needed (2026-12-19): the client sends its stops with the first state, before the mulligan is answered, and stops that arrive while Forge already waits at a skipped phase end that wait (Forge 2.0.16 passes priority itself in `PlayerControllerHuman.applyYieldUpdate`). Covered by `PhaseStopsTest.stopsThatArriveLateEndTheWaitingPrompt`.
- **Deck management** (plan) → Phase 016: saved decks in the browser, editor with Forge card search and Forge format legality.
- **Illegal combat damage split** (phase 003) → Phase 014: the gateway refuses what Forge's desktop dialog would refuse.
- **Formatter and linter** (owner, phase 007) → Phase 013: ESLint, Prettier, `.editorconfig` and Spotless for Java.
- **Opponent's face-down cards clickable** (phase 004) → Phase 013: creatures on the battlefield always worked; cards face down in exile were refused.
- **Readable counter names** (phase 004) → Phase 013: Forge sends `+1/+1` already, only our test data said `P1P1`; common names are translated.
- **Sealed and best-of-three** (phase 010 open items) → Phase 012: sealed pods, matches of up to three games with sideboarding, standings.
- **Booster draft** (owner) → Phase 010: draft with friends and AI drafters, seed + pick log for replays, deck building, play the drafted decks.
- **Games with a seed** (owner) → Phase 008: for the AI-vs-AI simulator and the gateway's game tests. Seeds per room were not built: Forge has one random generator per JVM, shared by all rooms; that would need a Forge patch.
- **Card images** (plan, phase 004) → Phase 009: Scryfall images through the gateway with a disk cache, text fallback, large preview.
- **Combat badge covers card text** (phase 007) → Phase 007: badges moved into their own strip at the card bottom.
- **Two *Undo* buttons** (phase 007) → Phase 007: own button removed; Forge's second button reads *Undo* exactly when undo is possible.
- **Play against an AI with a random deck** (owner) → 2026-12-19, without a phase: choice on the start page, drawn from all `decks/*.txt` in the browser; the deck is not named, it shows at the table.
- **Node.js 20 deprecation warning in CI** (owner) → 2026-12-19, without a phase: `actions/upload-artifact@v7` (v5 still ran on Node.js 20).
- **Tests for heartbeat close and rate-limit close** (phase 005) → 2026-12-19, without a phase: `ConnectionLimitsTest`.
- **Show the damage each blocker needs** (phase 014) → Phase 017: shown per creature, and the dialog starts with Forge's automatic split.
- **Per-card auto-yield** (phase 008) → Phase 018.
- **Pass until the stack is empty** (phase 008) → Phase 019.
- **Scry lists the whole library** (phase 022) → Phase 026: only the looked-at cards, each to the top or the bottom.
