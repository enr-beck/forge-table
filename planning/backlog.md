# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Card images** (plan, phase 004): images from the Scryfall API, cached, following its usage guidelines (rate limit, user agent). Also solves the awkward rotated text of tapped cards (phase 004).
- [ ] **Two *Undo* buttons** (phase 007): with a spell on the stack Forge labels its second button *Undo*, next to our own *Undo*. Option: hide ours while Forge offers one – but only if that does not need guessing from the label text.
- [ ] **Combat badge covers card text** (phase 007): the *Attacking*/*Blocking* badge sits over a line of oracle text; move it to the card edge.
- [ ] **Readable counter names** (phase 004): Forge sends `P1P1 ×1`; show `+1/+1` etc. via UI translations, no rules logic.
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **Spectators** (plan): join a room read-only; needs its own hidden-info view (no hand of either player).
- [ ] **Deck management** (plan): save and pick decks instead of pasting a text list each time.
- [ ] **Booster draft** (owner): friends draft together in a room (open packs, pick, pass), build a deck from their picks and then play each other. Forge already has the draft logic (`forge.gamemodes.limited.BoosterDraft`, including AI drafters for empty seats); the gateway only translates. Open questions: which sets, how many seats, pick timer, deck building UI (basic lands), and whether sealed (`SealedCardPoolGenerator`) comes along as an easier first step.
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
- [ ] **Games with a seed** (owner): reproducible games, e.g. to replay bugs. Forge draws (almost) all randomness from `forge.util.MyRandom`; `MyRandom.setRandom(new Random(seed))` works, Forge's own `SimulateMatch -s <seed>` does that. Limits: the field is static (one generator per JVM, shared by all rooms), the AI swaps it temporarily during simulations (`FlatMonteCarloPicker`, `SpellAbilityPicker`), and with humans the same seed only gives the same game if their moves are replayed too. Easy first step: `-Dsim.seed=…` for the AI-vs-AI simulator and single-game tests. Per-room seeds in the gateway would need a Forge patch (per-game random) – only if really needed.
- [ ] **Tests for heartbeat close and rate-limit close** (phase 005): checked by reading the code only. Add if they ever misbehave.

## Done and discarded
- (none yet)
