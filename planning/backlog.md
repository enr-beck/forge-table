# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **Spectators** (plan): join a room read-only; needs its own hidden-info view (no hand of either player).
- [ ] **More tips from the AI** (phase 020): attacks, blocks, mulligan, targets of the suggested play, answers to the stack. Each needs its own question to Forge's AI (`AiAttackController`, `AiBlockController`, …) and a new check that the game stays unchanged and nothing hidden shows (`AiTipsTest`); an answer to the stack depends on what the opponent may hold more than a main phase does.
- [ ] **Reasons for the tip "play nothing"** (owner, phase 020): say why, card by card, e.g. "Grizzly Bears: wait for main phase 2" or "Shock: no good target". Forge has no reasons in words, only a keyword per checked card (`AiPlayDecision`: `WaitForMain2`, `WaitForCombat`, `CantAfford`, `TargetingFailed`, `WouldDestroyLegend`, …). The result of the AI does not carry it, so the gateway would ask for each hand card (`AiController.canPlaySa`, public; not tried yet), inside the same `GameMemento` as the tip. Often the keyword is only `CantPlayAi`: then keep the general text. Not worth it for "play this card": there it is almost always just `WillPlay`.
- [ ] **Commander with more than two players** (plan, phase 007 out of scope): rooms with 3–4 seats, Commander format.
- [ ] **Drafts with several sets** (owner): instead of one set for all boosters, either *custom* (the host picks a set per round; for sealed, per booster) or *random* (the gateway draws the sets from the draft seed, so replays still work). Starting point: `ForgeDraft` already adds one product per round, all from the same set today. Touches the protocol (one `setCode` → a list, also in `DraftLog`; old logs must stay replayable), `SealedPools`, the basic lands (`landSetCode()`) and double pick (set per draft in Forge, not per round). Open: random per round (everyone opens the same set) or per booster as in Forge's chaos draft (`ChaosBoosterSupplier`)? The latter mixes pack sizes within a round; check first whether `DraftEngine`'s lockstep copes. Also open: limit the random pool (e.g. by years). Decided (owner, 2026-12-19): the lobby shows the drawn sets before the start, with a button to draw again.
- [ ] **Format filter for long choice lists** (owner, 2026-12-19, seen with *Petrified Hamlet*; the search is done in phase 023): "choose a land card name" lists every land Forge knows, "any card name" (*Pithing Needle*) far more. (1) Checkbox "Only cards from Standard", on at first and can be switched off, because other names are allowed too. A room has no format, so the gateway takes the narrowest of `DeckFormats` in which the player's own deck is legal (never the opponent's: that would give away something about their deck) and sends which options belong to it (`GameFormat.getFilterRules`; additive field in `ChooseRequest`); this also drops the Alchemy versions ("A-Base Camp"). Alternative: the host sets a format for the room. Postponed by the owner (2026-12-19) until the parallel protocol changes are merged. (2) Names listed twice ("Academy Ruins") become one in `RequestMapper`; probably `CardDb.facesByName` also holds them under another name (not checked). Forge reads only the name from the answer (`PlayerControllerHuman.chooseSingleCardFace`). Kept in the backlog by the owner (2026-12-19).
- [ ] **Forge's preconstructed decks** (owner, 2026-12-19): offer the decks Forge ships (`QUEST_PRECON_DIR`, `DeckType.PRECONSTRUCTED_DECK`) next to the sample decks, as a searchable group of their own, for the player and the AI. The gateway reads them through Forge and sends the list (protocol change). Most are probably not Standard-legal, so show the formats as for saved decks. Open: later also quest opponents' decks (`quest/duels`, `quest/challenges`; mainly for the AI), Forge's random decks (colour, theme) and, with the Commander format, `COMMANDER_PRECON_DIR`. Not net decks: Forge downloads them.
- [ ] **Sounds for game events** (owner, 2026-12-19): short sounds for damage by a spell or ability, a countered spell, winning and losing, the turn passing to the other player, and drawing a card. Win/lose and the turn change can be read from today's messages (`gameOver`, `activePlayerId`). The rest should come from Forge's events, not from comparing two states in the client (a smaller library is not always a draw): additive message with the kind of event and the player, protocol change. Starting points: `GameEventPlayerDamaged` (has `combat`), `GameEventCardChangeZone` (library → hand, as in Forge's `EventVisualizer`). Forge has no event of its own for "countered": `GameEventSpellRemovedFromStack` without `GameEventSpellResolved` before it is a candidate, not checked; `hasFizzled` means illegal targets. Send only kind and player, never the card (`HiddenInfoTest`). Client: volume and off switch in the settings, sounds close together merged (drawing seven cards), no replay after a reconnect; browsers allow sound only after the first click. Decided (owner, 2026-12-19): own sounds generated with Web Audio, no sound files; on at first, at a low volume.

**B. Gateway & protocol**
- [ ] **Explicit "reply accepted" message** (phase 004): the reply lifecycle relies on `invalid_reply` arriving before the next request. Only if dialogs flicker.
- [ ] **Stop `HostedMatch` on room removal** (phase 005): only needed if rooms are ever removed while a game is running.

**C. Hosting & operations**
- [ ] **Fixed address / own domain** (plan, phase 006 out of scope): named Cloudflare tunnel instead of a new `trycloudflare.com` address on every start.
- [ ] **Permanent server** (plan → *Hosting*, options B/C): ≥ 4 GB RAM; measure the smallest working `-Xmx` first.
- [ ] **Access password on top of invite codes** (phase 006 out of scope).

**D. Tests & quality**
- [ ] **Concede after reconnect without a winner** (phase 025, CI run 50449322365, passed on rerun): `RoomGameTest.twoHumansPlayReconnectAndConcede` got `gameOver` with an empty winner once. Probably the same race at the end of a game as *Best of three can get stuck*.
- [ ] **Play a whole game through the tunnel with friends** (phases 007, 008): manual check of drag & drop, stops and auto-pass over a real connection.
- [ ] **Best of three can get stuck** (phase 020): when a player concedes right at the start of a game, the next game sometimes never begins. `BestOfThreeTest.matchOfThreeWithSideboardingAndStandings` fails in about 2 of 20 runs. Cause: Forge syncs the game view from two threads when a game ends (`HostedMatch.endCurrentGame` and the event forwarder; `ConcurrentModificationException` in `DeltaSyncManager.collectDeltas`). Seen once as well: `NullPointerException` in `MatchScores.wins`, because a player has no outcome yet.
- [ ] **Generate the README screenshots** (owner; after phase 020): `npm run screenshots` plays to the five scenes in `docs/images/` with Playwright, real gateway and a fixed seed, so a run shows the current client and `git status` shows which views changed. Needs: a way to seed the server (today only tests and simulator use `GameSeed`; one generator per JVM is fine for a single game), fixed game steps, repeatable draft boosters and AI picks (not checked yet), no random or animated parts in the client. Before each photo the script checks that the expected cards are on the table and otherwise fails, because a Forge update or changed deck list can change the game; then pick another seed. Card images from the local cache, so it runs on the owner's machine, not in CI. Seed rather than recorded gateway messages: recordings lack new protocol fields. Afterwards shorten the screenshot rule in `CLAUDE.md` section 9 to: run it, look at the changed images, commit.

## Done and discarded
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
