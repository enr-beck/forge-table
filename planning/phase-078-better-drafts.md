# Phase 078 – Better drafts

## Scope
Two things Forge can do in drafts that forge-table did not use (Forge survey, 2026-12-23).

- **AI sideboarding:** in a best of three the AI kept its deck, while people could change theirs.
- **Themes for random sets:** *Random sets* drew from every set; Forge knows themes such as core sets or one plane.

Out of scope: choosing the AI's cards for it (Forge's mode "human for AI"), a theme for *Open a draft* on the start page (it is chosen in the lobby), own themes.

## Decisions
- **AI sideboarding is always on:** `Room` builds the `GameRules` itself and now sets `setAISideboardingEnabled(true)`, Forge's own default. It only matters in matches of several games, so in draft and sealed.
- **What the AI knows:** Forge reads the whole main deck the opponent played in the last game (`Match.getPlayedMain`), not only the cards seen. That is Forge's rule; the gateway adds none of its own. `docs/playing.md` says so.
- **The log names the swaps:** Forge writes its log for every player to read, so everybody at the table sees the AI's swaps and the reasons ("the opponent plays 13 creatures"). Passed on as it is.
- **Themes are Forge's** (`ThemedChaosDraft`, `res/blockdata/chaosdraftthemes.txt`). Left out: "All sets" (= no theme) and themes with fewer than three sets. The names of known themes are translated; a new one shows Forge's English label.
- **Reprint sets can be drafted:** the masters theme consists of them, and we offered only core sets and expansions. Fourteen more sets, also under *One set*. Not Chronicles (small boosters; Forge leaves it out too) and not Modern Horizons (type "Draft" in Forge, like Conspiracy).
- **Same seed, other sets:** a seed typed in again draws other random sets than before this phase, because there are more to draw from. Replays are not affected: the pick log holds the sets.
- **Protocol:** version 74 (71 to 73 are reserved for phases built at the same time): `themes` in `draftSets`, `theme` in `configureDraft` and `draft`.
- **No table scenario:** a scenario is a single game and cannot start in a draft lobby. By hand: open a sealed event with 2 seats, best of three, concede game one and read the log of game two.

## Work packages
- [x] Gateway: AI sideboarding, `DraftThemes`, reprint sets + `BestOfThreeTest`, `DraftEngineTest`, `DraftPodTest`
- [x] Protocol, fixtures, contract test
- [x] Web: theme in the lobby, texts
- [x] Docs, `CHANGELOG.md`
- [x] README screenshots: none shows the lobby settings, nothing to renew

## Status log
- 2026-12-23: Phase created and built on branch `claude/better-drafts`.
- 2026-12-23: Lobby and first pack of a masters draft checked in the browser. `check.sh --full` green (373 gateway tests, 743 web tests).

## Open items
- none
