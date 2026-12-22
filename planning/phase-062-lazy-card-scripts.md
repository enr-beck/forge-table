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
- **Open:** gateway and tests, tests only, or not at all: decided after the measurement and the list above (owner).
- **Open:** does a lazily loaded game play the same as before (same seed, same game: `FuzzRepeatTest`)?
- **Configuration:** if the gateway gets it, as an environment variable with its default in `Config` and
  `.env.example` (CLAUDE.md section 3), e.g. `FT_LAZY_CARD_SCRIPTS`.
- **Protocol:** unchanged.

## Work packages
- [ ] Measurement of the start-up time, both ways (local and CI)
- [ ] List of everything that needs all cards, with the result under lazy loading (works / breaks / slower)
- [ ] Decision with the owner
- [ ] Gateway: set the preference in `ForgeBootstrap` (and `Config` / `.env.example` if configurable) + JUnit test
- [ ] Tests that need all cards still green: deck checks, card search, name choices with format filter, draft, puzzles
- [ ] `scripts/check.sh --full`, CI times compared
- [ ] `CHANGELOG.md` (faster gateway start, new setting), `docs/hosting.md` if a setting is added

## Status log
- 2026-12-22: Phase created from the backlog (phase 057).

## Open items
