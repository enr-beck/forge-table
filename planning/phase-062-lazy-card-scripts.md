# Phase 062 – Lazy card scripts

## Scope
At start-up Forge reads every card script (`FModel.initialize` in `ForgeBootstrap`). In CI the first test of each of
the 3 test JVMs takes 25–37 s for that (`ScenarioRemoteTest.unansweredQuestionFallsBack` 25–29 s in CI, 3.5 s
locally once Forge is loaded; phase 057), and the gateway itself starts as slowly. Forge can load a card's script only
when it is first needed: `FPref.LOAD_CARD_SCRIPTS_LAZILY` (read in `FModel.initialize`; off on mobile).

- **Measure first:** time of `ForgeBootstrap` with and without the preference, locally and in CI (step "Slowest
  gateway tests", first test of each JVM).
- **Find what needs every card:** gateway code that lists or searches all cards: `deck/CardLookup`, `deck/CardSearch`,
  `deck/DeckCheck`, `deck/ForgeDecks`, `forge/ChoiceFormat` (card names, format filter), `images/StandardArt`,
  `server/DraftPod` (boosters); in Forge: `DECKGEN_CARDBASED` deck generation (`FModel`), puzzles, precons, the AI.
- **Switch it on** where everything still works the same, for the gateway and the tests; otherwise only for the tests,
  or not at all.

Out of scope: patching Forge (`vendor/forge` stays unmodified, CLAUDE.md section 1).

## Decisions
- **No lazy loading (owner, 2026-12-21):** it breaks the card search and random AI decks, makes the first draft wait and
  does not shorten the CI step. Instead Forge starts without the data of its card-based deck generator
  (`FPref.DECKGEN_CARDBASED` off in `ForgeBootstrap`), for the gateway and the tests.
- **Same game with the same seed:** yes, also between lazy and not lazy (status log).
- **Configuration:** none. The gateway never uses that data, so a host has nothing to choose.
- **Protocol:** unchanged.

## Work packages
- [x] Measurement of the start-up time, both ways (local and CI)
- [x] List of everything that needs all cards, with the result under lazy loading (works / breaks / slower)
- [x] Decision with the owner
- [x] Gateway: `DECKGEN_CARDBASED` off in `ForgeBootstrap` + `ForgeBootstrapTest`
- [x] Tests that need all cards still green: deck checks, card search, name choices with format filter, draft, puzzles
- [x] `scripts/check.sh --full`, CI times compared
- [x] `CHANGELOG.md` (faster gateway start); no setting, so nothing in `docs/hosting.md`

## Status log
- 2026-12-22: Phase created from the backlog (phase 057).
- 2026-12-21: Measured and compared, nothing built in yet; the choice is with the owner.
- 2026-12-22: Owner chose: no lazy loading, only leave out the deck generator data. Built in; `scripts/check.sh --full`
  green (301 gateway tests), CI green (run 50930637124). There: Forge start alone 3.3 s (before 4.9–8.8 s in the CI runs
  of 2026-12-21), step "Gateway tests" 3:07 (before 3:03–3:50), first tests per JVM 22, 17 and 13 s (before 23–38, 18–29
  and 13–17 s). Runners differ in speed, so part of this is the runner; compared on the same day the start saves about
  2 s alone and 3–5 s with 3 JVMs, and the step as a whole no measurable time.
- Screenshots current: the phase changes nothing in the web client. No scenario: nothing shows at the table.

### Measurement (2026-12-21, Forge 2.0.16)
`ForgeBootstrap` (its `FModel.initialize`), median of 3 starts, 2 CI runners per variant
(4 for today; their speed differs a lot, so compare ranges):

| Variant | Cloud workspace, alone | CI, alone | CI, 3 test JVMs at once | Whole step "Gateway tests" |
|---|---|---|---|---|
| Today (all scripts read) | 4.9 s | 5.9–9.0 s | 14–20 s | 3:13–3:51 |
| Lazy (`LOAD_CARD_SCRIPTS_LAZILY`) | 1.6 s | 1.7–2.8 s | 5–8 s | 3:03 / 3:51, 1 test failed in each |
| All scripts, without `DECKGEN_CARDBASED` | 2.6 s | 4.2–4.3 s | 11–12 s | 3:35 / 3:42, green |

- First test per JVM in CI, today → lazy: `HiddenInfoTest.visibleCardsHaveScryfallImageKeys` 26/38 s → 17/25 s,
  `ScenarioRemoteTest.unansweredQuestionFallsBack` 20/27 s → 12/18 s, `SelectionCombatTest.unknownStackItemIsRefused`
  13/17 s → 13/16 s. So 25–37 s was never the card scripts alone: the start itself is 14–20 s of it (3 JVMs share
  the CPUs), the rest is the first game in a cold JVM.
- The whole test step does not get faster with lazy loading: later tests pay for the cards.
- Lazy still parses every script once at start (Forge builds an index of the card names, 0.9 s here) and throws the
  result away; the saving is the card database and the deck generator data.
- About 2 s of today's 4.4–5.0 s here is that deck generator data (`DECKGEN_CARDBASED`: `CardRelationMatrixGenerator`,
  `CardArchetypeLDAGenerator`). Lazy mode skips it. The gateway never uses it: `generateCommanderDeck` builds without
  it (`isCardGen` false), the other readers are Forge's own deck screens and quest mode. Switched off with all scripts
  read, every comparison below gives exactly today's output.

### What needs all cards, under lazy loading
Compared by a throwaway program: the same calls in a fresh JVM, both ways at the same time, output compared line by line.

| Place | Result | Details (today → lazy) |
|---|---|---|
| `deck/CardSearch` | **breaks** | 0 hits for everything: `getUniqueCards` lists only the cards loaded so far; 4 of 13 `DeckEditorTest` fail. In the CI runs they passed, only because an earlier test in the JVM had loaded all cards |
| `RoomRegistry.generatedDeck` (random AI deck: Brawl, Oathbreaker, Tiny Leaders) | **breaks** | `NoSuchElementException` with no card loaded; later it picks only from the cards loaded so far |
| `server/DraftPod`, boosters | slower | same packs (13 sets, 3 packs each), but the first pack takes 18 s instead of 1.4 s; `BestOfThreeTest` fails in CI (no `draft` message within 10 s) |
| `deck/PreconDecks` | slower, 1 of 689 differs | 3.0 → 9.9 s (in the background after the start); "Ultimate Sacrifice" lists its basic lands in another order |
| `images/StandardArt` | differs slightly | a few cards get another printing, e.g. Lightning Bolt, Brainstorm, Raging Ravine; which one depends on the cards loaded before. For Lightning Bolt and Brainstorm the lazy picture is the better one, see open items |
| `deck/CardLookup` | 1 difference | same for all deck cards; a flavor name of a printing ("SpongeBob SquarePants") is unknown unless its card is loaded |
| `deck/DeckCheck` | works, slower | same for all 55 sample decks, 0.2 → 0.5 s |
| `deck/ForgeDecks` | works | same cards and printings |
| `forge/ChoiceFormat`, "name a card" | works, slower once | Forge loads the rest first (`ensureAllCardsLoaded`): 6 s in the middle of the first such game |
| `DECKGEN_CARDBASED` | skipped | not used by the gateway |
| Puzzles | works | `PuzzleGameTest` green; Forge loads cards by name |
| AI | works | `AiVsAiGoldenTest` and `AiVsAiDeterminismTest` green, so the same games as today |
| Same seed, same game | works | `FuzzRepeatTest` green, and its game has the same 172 bot decisions with and without lazy loading. (It failed once on 2026-12-21 on PR 85 without lazy loading, so it is not fully stable anyway.) |

The two breaks could be repaired with Forge's public `StaticData.ensureAllCardsLoaded()` before the search, the random
deck and a draft; the first of these then waits about 6 s here, longer on a slow machine.

## Open items
- `StandardArt` today shows another card's picture for some cards: Forge's `getAllCards(name)` also returns cards that have
  the name on another face (Lightning Bolt → "Emeritus of Conflict", Brainstorm → "Harmonized Trio"). Found while
  comparing, not caused by this phase; not fixed.
