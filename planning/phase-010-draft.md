# Phase 010 – Booster draft

## Scope
Friends can only play constructed decks they paste in. A booster draft (open packs, pick, pass, build a deck from the picks, play) is the classic way for a group to play on equal terms – and it should be reproducible: the same seed gives the same packs and AI picks, and seed plus pick log replays a whole draft.

- **Gateway:** draft pods with up to 8 seats (human or Forge AI drafter), lockstep picks, seed and pick log, deck submission from the pool, pairing into normal match rooms.
- **Protocol:** messages for create/join/leave a draft, seats, packs, picks, pool, deck submission, pairing; version 8.
- **Web:** draft lobby, draft screen, deck builder, pairing; pick log download.

Out of scope: sealed, cubes and custom drafts, Conspiracy-style "draft matters" cards, Commander drafts, multi-set blocks (one set for all packs), spectators.

## Decisions
- **Seed mechanism:** `main` has `GameSeed` (phase 008, simulator and tests only): it replaces `MyRandom` globally, which is fine for one game per JVM but not for a server with several rooms. Forge draws its randomness from one static `forge.util.MyRandom` shared by all games in the JVM, so swapping it for a seeded generator would mix our numbers with other rooms' games. Instead `SeededRandom` installs a small router into `MyRandom` once: on a thread inside `SeededRandom.with(seed, …)` all draws come from that seed, every other thread keeps Forge's generator. Forge stays unmodified. Residual risk: Forge's *simulation* AI (off by default) swaps `MyRandom` globally for a moment; the router is re-installed when it notices (the same happens after `GameSeed.apply` in tests). Test `otherThreadsUsingForgesRandomDoNotDisturbTheDraft` hammers `MyRandom` from another thread during a draft.
- **Sub-seeds:** one 64-bit draft seed (16 hex digits). Each pack gets `derive(seed, "pack", round, seat)` (SplitMix64), each AI pick `derive(seed, "ai-pick", seat, step, n)`, each AI deck `derive(seed, "ai-deck", seat)`, timer/AI-takeover picks `derive(seed, "auto-pick", …)`. So packs do not depend on picks, and a new random purpose later does not shift existing drafts. Forge's AI pick (`LimitedPlayerAI.chooseCard` → `CardRanker`) uses no randomness for normal sets anyway; the seeds make it safe if it ever does.
- **Forge does the draft:** `ForgeDraft extends BoosterDraft` only to use the protected constructor and product list without Forge's set dialogs (`SGuiChoose`). Packs from `UnOpenedProduct(FModel.getMagicDb().getBoosters().get(set))`, passing (`passPacks`, direction per round, double-pick rule of the set), rounds (`startRound`), AI picks and AI decks (`LimitedPlayerAI.buildDeck`) are Forge's. Forge 2.0.16 also has a network draft host (`BoosterDraftHost`), but it is tied to Forge's own lobby/event classes and lets seats pick asynchronously with wall-clock timers; not reusable here.
- **Lockstep picking (`DraftEngine`):** every seat picks once per step; packs move only when all have picked. The log sorts a step's picks by seat, so neither the result nor the log depends on who clicked first (`orderOfHumanPicksWithinAStepDoesNotChangeTheResult`). A pick names an index into the seat's current pack plus the step it saw; stale, double and foreign picks are refused (`stale_pick`, `already_picked`, `bad_pick`).
- **Pick log + replay:** seed + set + seats give the packs and all AI picks; human picks are not random, so the log lists every pick (`DraftLog` in the protocol, downloaded as JSON). `DraftEngine.replay` applies the human picks and must reproduce the log exactly (test + `exec:exec@draft-replay`). AI picks made for a person (timer, takeover) are logged with `auto: true` and replayed as recorded.
- **Taking over a seat:** a person's Forge player cannot become an AI player mid-draft, so `StandInDrafter` (a `LimitedPlayerAI` that never drafts itself) is shown the seat's pool and pack and Forge's `chooseCard` decides.
- **Sets:** Forge editions of type CORE or EXPANSION with a booster definition, normal draft type and a release date not in the future (137 sets in Forge 2.0.16). Left out: Conspiracy-style "draft matters" sets (their cards ask questions during the draft through `SGuiChoose`), Commander drafts, cubes, multi-set blocks. Default set `FDN` (Foundations).
- **Rooms:** a draft is its own "pod" (`DraftPod`, codes from the same space as rooms, own tokens hashed like room tokens). A drafted match is an ordinary `Room` with both decks preset and ready, so the game code is unchanged; the connection keeps its draft seat while it plays. Pairing: an AI drafter at once; two people when both chose each other.
- **Host:** seat 0 (the creator) sets set, seed and seats and starts. If the host leaves, the next player becomes host; while the host is away, anybody may hand an absent seat to the AI.
- **Deck building:** the client sends pool indices plus five basic land counts; the gateway builds the Forge `Deck` (rest of the pool = sideboard, basics from the draft's set) and checks it with `DeckFormat.Limited.getDeckConformanceProblem` (40 cards minimum). No deck rules in the client.
- **Hidden information:** `draftPack` and `draftPool` go only to their seat; everyone sees counts (`DraftSeatState.picks`, `picking`). The pick log, which names every pick, is sent only after the last pick. `DraftPodTest.eachPlayerSeesOnlyTheirOwnPackAndPool` checks that no message to one player names a card only the other has seen.
- **Playwright:** CLAUDE.md allows one smoke test; the draft flow was checked once in a real browser with a temporary script (two players + one AI drafter, full draft, deck, match vs AI drafter) instead of adding a second e2e test.
- **Protocol:** version 8: `getDraftSets`, `createDraft`, `configureDraft`, `joinDraft`, `resumeDraft`, `leaveDraft`, `startDraft`, `draftPick`, `handToAi`, `submitDraftDeck`, `chooseOpponent` / `draftSets`, `draftJoined`, `draft`, `draftPack`, `draftPool`, `draftLog` (both sides, fixtures, contract test).

## Work packages
- [x] Gateway: `forgetable.gateway.draft` (seeded randomness, Forge draft driver, pick log, replay, `DraftReplayMain`) + JUnit tests (`DraftEngineTest`: determinism, replay, JSON round trip, pick validation, concurrent randomness)
- [x] Gateway: draft pods in the registry (codes, tokens, reconnect, AI takeover, pick timer, pairing into rooms) + JUnit tests (`DraftPodTest`: lobby, hidden info, reconnect, timer, deck, pairing)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, version 8
- [x] Web: draft lobby, draft screen, deck builder, pairing, pick log download; texts in `i18n/de.json` and `en.json`, colours via `theme.css`; Vitest
- [x] Playwright smoke test still green
- [x] `CHANGELOG.md`, README ("Play a draft", replay, settings, troubleshooting), `.env.example`

## Status log
- 2026-12-18: Phase created (owner's prompt: reproducible draft, also with other human players).
- 2026-12-18: Maven works in the cloud workspace through a mirror to `repo1.maven.org` (see learnings), so gateway tests ran locally. `DraftEngineTest` 7/7, `DraftPodTest` 7/7, contract test green. A full 8-seat FDN draft (336 picks, 14-card packs) takes ~2 s; Forge start ~6 s.
- 2026-12-18: CI on `phase-010-draft`: gateway, AI vs AI and Playwright green with the gateway part (run 50400932307); web job then failed only because the client was not updated yet.
- 2026-12-18: Web done; Vitest 140/140. Browser check against a local gateway (temporary Playwright script, not committed): lobby, settings, 3-seat draft to the end, deck of 40, match against the AI drafter starts; no page errors. Fixed: Forge's oracle texts contain `\\n` literally, `DraftCards` turns them into line breaks.

- 2026-12-18: Smoke test needed `exact: true` on the room's *Join* button (the start page now also has *Join draft*). CI green on `phase-010-draft` (run 50402858083): gateway, AI vs AI, web and Playwright. Phase done; PR against `main` opened, not merged.
- 2026-12-18: Pack sorted by rarity, rarest first, then colour and name (owner, after trying it). Display only: a pick still names the index in the gateway's pack. Your picks and the deck builder stay sorted by colour, with lands at the end and copies of a card shown once with a count (`CardStacks`; a click moves one copy).
- 2026-12-18: **Suggest lands** in the deck builder (owner): `DraftPod.suggestLands` passes the chosen cards to Forge's `DeckgenUtil.suggestBasicLandCount`; protocol 9 (`suggestLands` / `suggestedLands`). Forge's limits: hybrid mana is not counted, colours of picked nonbasic lands neither, and from 30 nonland cards on it fills up to 60.
- 2026-12-19: Browser check (2-seat FDN draft): *Suggest lands* and closing the preview on click work. **Card preview** (owner): after a click it stays closed until the pointer moves at least 4 px (`hover` / `closeOnClick` in `CardImages.tsx`; browsers send `mouseenter` when a new card appears under a resting pointer); the text face shows until the large image has loaded. Web only.

## Open items
- Replay in the browser (watch a past draft pick by pick) – today replay is the `exec:exec@draft-replay` command.
- Draft-matters sets (Conspiracy), cubes and multi-set blocks: need Forge's draft-time questions (`SGuiChoose`) forwarded to the browser.
- Sealed (`SealedCardPoolGenerator`) would reuse the deck builder and pairing. → Phase 012
- Matches between drafters are single games; no standings or best-of-three. → Phase 012
- The seed covers the draft only; the matches afterwards are not seeded (`GameSeed` is global, see Decisions). `SeededRandom` could give each room its own seed later, if every game thread ran inside it.
