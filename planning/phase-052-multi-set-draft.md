# Phase 052 – Drafts with several sets

## Scope
A draft or sealed event used one set for every booster. Friends want mixed drafts: a set per pack round, chosen by the host or drawn at random.

- **Set mode** in the draft lobby: *One set* (as before), *A set per pack* (the host picks the set of each of the three rounds), *Random sets* (the gateway draws three different sets from the draft seed).
- **Sealed** opens two boosters of each round's set (six in all).
- **Pick log and replay** know the set of each round; older logs still replay.

Out of scope: a random set per booster (Forge's chaos draft, `ChaosBoosterSupplier`), limiting the random pool (e.g. by years), cube drafts.

## Decisions
- **Random per round, not per booster** (owner, 2026-12-20, decision card "Pro Runde ein Set"): in a round everyone opens the same set, pack sizes within a round stay equal.
- **Lobby shows the drawn sets before the start, with a button to draw again** (owner, 2026-12-19). *Draw new sets* = `configureDraft` with a new random seed; the sets follow from the seed (`DraftSeeds.derive(seed, "set", round)` over `DraftSets.cached()`), so a seed typed in random mode draws the same sets again as long as Forge offers the same sets.
- **Reproducibility:** the pack seeds are unchanged (`derive(seed, "pack", round, seat)`, `derive(seed, "sealed-pack", seat, n)`), so single-set drafts and old pick logs come out exactly as before. The log stores the sets explicitly (`setCodes`), because the random pool changes with new Forge versions and release dates.
- **Basic lands:** the first round's set that has basic lands (`DraftSetList.landSetCode`). **Double pick:** from the first round's set (Forge sets it per draft, not per round).
- **Protocol:** version 51 (first 45, renumbered at the merge with main, which took up to 50 meanwhile): `setMode` and `setCodes` in `createDraft`/`configureDraft`; `setMode` and `sets` (one per round) in `draft`, whose `setCode` is the first round's set and `setName` "A / B / C" when the rounds differ; `setCodes` in `DraftLog` (null = `setCode` in every round, also for older logs; the web client and `DraftReplayMain.readLog` add it when missing); `sets` in `draftReplay`.

## Work packages
- [x] Gateway: `DraftSetList` (per-round editions, random draw, from log); `ForgeDraft`, `SealedPools`, `DraftEngine`, `DraftReplayer`, `DraftPod`, `DraftReplays`, `DraftReplayMain` use it. Tests: `DraftEngineTest` (each round opens its set, log round trip and replay, single-set log layout, random sets follow the seed), `DraftPodTest` (set modes in the lobby, errors, sealed with a set per round)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: set mode select, three set selects, drawn sets list with *Draw new sets*, current round's set in the picking header; texts in `de.json`/`en.json`; tests in `DraftScreen.test.tsx`, `replay.test.ts`
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: `draft.webp` shows the picking screen, which looks the same for one set

## Status log
- 2026-12-21: Phase created and built; `scripts/check.sh` green.

## Open items
- None.
