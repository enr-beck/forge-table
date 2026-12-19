# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **Spectators** (plan): join a room read-only; needs its own hidden-info view (no hand of either player).
- [ ] **Tips from the AI** (owner): a *Tip* button that shows what Forge's AI would do next, to help a friend who does not know the game well; so it must work in games against friends too, not only against the AI. Start small: on request, own main phase, without simulation; attacks, blocks and mulligan later. Starting point: `AiController.chooseSpellAbilityToPlay()` under a temporary AI controller (`Player.runWithController`, as in Forge's `AvailableActions`); the gateway passes on the choice, the client highlights the card. Check first in a gateway test that a tip leaves the game state unchanged. Hidden information: the AI works on the real game state (`GameCopier.PRUNE_HIDDEN_INFO` is `false`), so a tip could indirectly reveal opponents' cards. Open: who may use it (room option or per player, visible to the opponent?), time limit.
- [ ] **Commander with more than two players** (plan, phase 007 out of scope): rooms with 3–4 seats, Commander format.
- [ ] **Drafts with several sets** (owner): instead of one set for all boosters, either *custom* (the host picks a set per round; for sealed, per booster) or *random* (the gateway draws the sets from the draft seed, so replays still work). Starting point: `ForgeDraft` already adds one product per round, all from the same set today. Touches the protocol (one `setCode` → a list, also in `DraftLog`; old logs must stay replayable), `SealedPools`, the basic lands (`landSetCode()`) and double pick (set per draft in Forge, not per round). Open: random per round (everyone opens the same set) or per booster as in Forge's chaos draft (`ChaosBoosterSupplier`)? The latter mixes pack sizes within a round; check first whether `DraftEngine`'s lockstep copes. Also open: limit the random pool (e.g. by years). Decided (owner, 2026-12-19): the lobby shows the drawn sets before the start, with a button to draw again.
- [ ] **Explain keyword abilities in the card preview** (owner): hovering a card (any card, not only creatures) lists its keywords next to the large preview, each with a short explanation, e.g. *First Strike – This creature deals combat damage before creatures without first strike.* Starting point: Forge has name and text ready (`CardStateView.getKeywords()` → `KeywordView` with title and reminder text, costs and amounts filled in), and these are the current keywords, including ones granted during the game. Touches the protocol (keyword list on the card state, only where the card face is visible → `HiddenInfoTest`) and `CardPreview` in `CardImages.tsx`. Decided (owner, 2026-12-19): Forge's English texts are enough, no translation; at the table only for now, not in draft or deck building.

**B. Gateway & protocol**
- [ ] **Explicit "reply accepted" message** (phase 004): the reply lifecycle relies on `invalid_reply` arriving before the next request. Only if dialogs flicker.
- [ ] **Stop `HostedMatch` on room removal** (phase 005): only needed if rooms are ever removed while a game is running.

**C. Hosting & operations**
- [ ] **Fixed address / own domain** (plan, phase 006 out of scope): named Cloudflare tunnel instead of a new `trycloudflare.com` address on every start.
- [ ] **Permanent server** (plan → *Hosting*, options B/C): ≥ 4 GB RAM; measure the smallest working `-Xmx` first.
- [ ] **Access password on top of invite codes** (phase 006 out of scope).

**D. Tests & quality**
- [ ] **Play a whole game through the tunnel with friends** (phases 007, 008): manual check of drag & drop, stops and auto-pass over a real connection.
- [ ] **Generate the README screenshots** (owner; after phase 020): `npm run screenshots` plays to the five scenes in `docs/images/` with Playwright, real gateway and a fixed seed, so a run shows the current client and `git status` shows which views changed. Needs: a way to seed the server (today only tests and simulator use `GameSeed`; one generator per JVM is fine for a single game), fixed game steps, repeatable draft boosters and AI picks (not checked yet), no random or animated parts in the client. Before each photo the script checks that the expected cards are on the table and otherwise fails, because a Forge update or changed deck list can change the game; then pick another seed. Card images from the local cache, so it runs on the owner's machine, not in CI. Seed rather than recorded gateway messages: recordings lack new protocol fields. Afterwards shorten the screenshot rule in `CLAUDE.md` section 9 to: run it, look at the changed images, commit.

## Done and discarded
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
