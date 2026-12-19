# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **Spectators** (plan): join a room read-only; needs its own hidden-info view (no hand of either player).
- [ ] **Deck management** (plan): save and pick decks instead of pasting a text list each time. Partly covered → Phase 008: the start page offers the `decks/*.txt` files in a dropdown (player and AI); still open: saving own decks.
- [ ] **Commander with more than two players** (plan, phase 007 out of scope): rooms with 3–4 seats, Commander format.
- [ ] **Pass until the stack is empty, per-card auto-yield** (phase 008): Forge has both (`YieldUpdate.StackYield`, auto-yield for repeating triggers), the client offers neither. Only if missed in play.

**B. Gateway & protocol**
- [ ] **Explicit "reply accepted" message** (phase 004): the reply lifecycle relies on `invalid_reply` arriving before the next request. Only if dialogs flicker.
- [ ] **Illegal combat damage split** (phase 003): `distribute` replies go to Forge unvalidated except count/length; check how Forge reacts to an illegal split.
- [ ] **Stop `HostedMatch` on room removal** (phase 005): only needed if rooms are ever removed while a game is running.
- [ ] **First upkeep can still stop** (phase 008): the phase stops arrive with the first state, when Forge may already sit in the first upkeep. One extra *OK* per game.

**C. Hosting & operations**
- [ ] **Fixed address / own domain** (plan, phase 006 out of scope): named Cloudflare tunnel instead of a new `trycloudflare.com` address on every start.
- [ ] **Permanent server** (plan → *Hosting*, options B/C): ≥ 4 GB RAM; measure the smallest working `-Xmx` first.
- [ ] **Access password on top of invite codes** (phase 006 out of scope).

**D. Tests & quality**
- [ ] **Tests for heartbeat close and rate-limit close** (phase 005): checked by reading the code only. Add if they ever misbehave.
- [ ] **Play a whole game through the tunnel with friends** (phases 007, 008): manual check of drag & drop, stops and auto-pass over a real connection.

## Done and discarded
- **Formatter and linter** (owner, phase 007) → Phase 012.
- **Opponent's face-down cards clickable** (phase 004) → Phase 012.
- **Readable counter names** (phase 004) → Phase 012.
- **Booster draft** (owner) → Phase 010: draft with friends and AI drafters, seed + pick log for replays, deck building, play the drafted decks.
- **Games with a seed** (owner) → Phase 008: for the AI-vs-AI simulator and the gateway's game tests. Seeds per room were not built: Forge has one random generator per JVM, shared by all rooms; that would need a Forge patch.
- **Card images** (plan, phase 004) → Phase 009: Scryfall images through the gateway with a disk cache, text fallback, large preview.
- **Combat badge covers card text** (phase 007) → Phase 007: badges moved into their own strip at the card bottom.
- **Two *Undo* buttons** (phase 007) → Phase 007: own button removed; Forge's second button reads *Undo* exactly when undo is possible.
