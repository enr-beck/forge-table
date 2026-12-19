# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Readable counter names** (phase 004): Forge sends `P1P1 ×1`; show `+1/+1` etc. via UI translations, no rules logic.
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **Spectators** (plan): join a room read-only; needs its own hidden-info view (no hand of either player).
- [ ] **Deck management** (plan): save and pick decks instead of pasting a text list each time. Partly covered → Phase 008: the start page offers the `decks/*.txt` files in a dropdown (player and AI); still open: saving own decks.
- [ ] **Play against an AI with a random deck** (owner): option on the start page to give the AI a random deck from `decks/*.txt`. Today it plays either the fixed default (`FT_AI_DECK`) or a deck the player picks or pastes. Open: reveal the deck name before the game or only afterwards; pick from all decks or only one format (e.g. `standard-*`).
- [ ] **Tips from the AI** (owner): a *Tip* button that shows what Forge's AI would do next, to help a friend who does not know the game well; so it must work in games against friends too, not only against the AI. Start small: on request, own main phase, without simulation; attacks, blocks and mulligan later. Starting point: `AiController.chooseSpellAbilityToPlay()` under a temporary AI controller (`Player.runWithController`, as in Forge's `AvailableActions`); the gateway passes on the choice, the client highlights the card. Check first in a gateway test that a tip leaves the game state unchanged. Hidden information: the AI works on the real game state (`GameCopier.PRUNE_HIDDEN_INFO` is `false`), so a tip could indirectly reveal opponents' cards. Open: who may use it (room option or per player, visible to the opponent?), time limit.
- [ ] **Commander with more than two players** (plan, phase 007 out of scope): rooms with 3–4 seats, Commander format.

**B. Gateway & protocol**
- [ ] **Opponent's face-down cards clickable** (phase 004): `findVisibleCard` may reject clicks on morph cards (`unknown_card`), making them untargetable. Fix in the gateway: resolve by id, Forge decides.
- [ ] **Explicit "reply accepted" message** (phase 004): the reply lifecycle relies on `invalid_reply` arriving before the next request. Only if dialogs flicker.
- [ ] **Illegal combat damage split** (phase 003): `distribute` replies go to Forge unvalidated except count/length; check how Forge reacts to an illegal split.
- [ ] **Stop `HostedMatch` on room removal** (phase 005): only needed if rooms are ever removed while a game is running.

**C. Hosting & operations**
- [ ] **Fixed address / own domain** (plan, phase 006 out of scope): named Cloudflare tunnel instead of a new `trycloudflare.com` address on every start.
- [ ] **Permanent server** (plan → *Hosting*, options B/C): ≥ 4 GB RAM; measure the smallest working `-Xmx` first.
- [ ] **Access password on top of invite codes** (phase 006 out of scope).

**D. Tests & quality**
- [ ] **Formatter and linter** (owner, phase 007): nothing in place yet – no Prettier, ESLint or `.editorconfig`, no Java formatter (e.g. Spotless with google-java-format) or Checkstyle. Add them, reformat the code base once in its own commit, and check them in CI (`npm run lint`, `npm run format:check`, Maven). Open: which rules (Prettier line width – the code uses ~120), how strict ESLint gets (`typescript-eslint` strict, `react-hooks`), whether Java gets a formatter at all or only `.editorconfig`.
- [ ] **Tests for heartbeat close and rate-limit close** (phase 005): checked by reading the code only. Add if they ever misbehave.
- [ ] **Node.js 20 deprecation warning in CI** (owner, 2026-12-19): the `gateway` job warns that `actions/upload-artifact@v4` targets Node.js 20 and is forced to run on Node.js 24 ([GitHub changelog](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/)). Move it to a major version that targets Node.js 24, in both places in `.github/workflows/ci.yml` (the gateway job and the Playwright report upload); the other actions are on `@v5` and not named in the warning.

## Done and discarded
- **Sealed and best-of-three** (phase 010 open items) → Phase 012: sealed pods, matches of up to three games with sideboarding, standings.
- **Booster draft** (owner) → Phase 010: draft with friends and AI drafters, seed + pick log for replays, deck building, play the drafted decks.
- **Games with a seed** (owner) → Phase 008: for the AI-vs-AI simulator and the gateway's game tests. Seeds per room were not built: Forge has one random generator per JVM, shared by all rooms; that would need a Forge patch.
- **Card images** (plan, phase 004) → Phase 009: Scryfall images through the gateway with a disk cache, text fallback, large preview.
- **Combat badge covers card text** (phase 007) → Phase 007: badges moved into their own strip at the card bottom.
- **Two *Undo* buttons** (phase 007) → Phase 007: own button removed; Forge's second button reads *Undo* exactly when undo is possible.
- (none yet)
