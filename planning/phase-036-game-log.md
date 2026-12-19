# Phase 036 – Game log at the table

## Scope
Forge keeps a log of every game (spells cast, attacks, damage, cards dying), and its desktop client shows it in a pane. forge-table sent none, so a player who missed what the opponent did had no way to look it up.

- **Gateway:** Forge's game log goes to each player, filtered for that player, new entries as they come.
- **Web:** a log panel at the table, shown and hidden with a button, newest entry at the bottom.

Out of scope: choosing the log's detail level in the client, saving or exporting the log, translating Forge's English log lines.

## Decisions
- **Which entries:** those of Forge's default detail level (`GameLogVerbosity.MEDIUM`, Forge's preference `DEV_LOG_ENTRY_TYPE`): no phase steps, no mana abilities. Forge's choice, not ours.
- **Hidden information:** Forge writes its log to be public (its own network play sends it unfiltered to every client): face-down cards are "Morph" or "Face-down card (H3)", hand and library cards are named only once revealed. The gateway still filters each entry with Forge's visibility (`mayView`) for its player: the card link (`cardId`) only for a card the player may see, and an entry whose source card the player may not see and whose text names that card's real name is dropped.
- **When filtered:** once per entry and player, when the entry is first sent (just after Forge wrote it). The filtered list is kept per seat, so a reconnect gets the same lines again and not a log re-filtered against later visibility.
- **Transport:** new server message `gameLog` with `reset` and `entries`: entries since the last `gameLog`; `reset` = drop the log first (new game of a match, reconnect, Forge's undo shortened the log). Sent with every state push, so no thread of its own.
- **Display:** Forge's lines as they are, except card ids in parentheses ("Grizzly Bears (57)"), which the client leaves out; hovering an entry with a card shows the card preview.
- **Protocol:** version 30 (29 is taken by phase 035 on another branch): new message `gameLog` (both sides + fixture + contract test, `HiddenInfoTest`).

## Work packages
- [x] Gateway: `GameLogFeed` (Forge's log → filtered entries per seat), sent from `JsonGuiRemote` + JUnit test
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, `HiddenInfoTest`
- [x] Web: log panel and toggle button, texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`, README feature list
- [x] README screenshots checked (outdated, renewing has to wait: see open items)

## Status log
- 2026-12-19: Phase created on the owner's request (backlog "Game log").
- 2026-12-19: Gateway `GameLogFeed` + `gameLog` message, web panel `GameLogPanel` (button in the header, open state in localStorage). `HiddenInfoTest#theLogShowsWhatHappenedAndNothingHidden` (scenario `game-log`: Lightning Bolt against a face-down Grizzly Bears, injected log lines about a hidden hand card, reconnect) green; `check.sh full` green in the cloud workspace (200 Java tests in 54 classes, 356 web/protocol tests). Browser check vs AI up to turn 5: the log reads well, turns as gold separators. Forge's undo (`GameLog.truncateTo`) sends a reset (not covered by a test of its own); `ScenarioStackTest#undoAManaAbility` still green.

- 2026-12-19: CI run 50500613029 green on `claude/project-thread-glpk01` (gateway tests 3:34, smoke test 0:25).

## Open items
- README screenshots: the table images (`combat`, `stack-and-preview`, `text-cards`) now miss the *Game log* button in the header, and `apps/web/src` changed a lot since `a539b65` anyway. Renewing needs card images from Scryfall, which the cloud workspace cannot reach: renew on the owner's machine with `browser-check --images`.
