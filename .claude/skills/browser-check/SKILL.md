---
name: browser-check
description: Look at the web client in a real browser - play a short scene against the real gateway (vs AI or two players) and take screenshots. Use for visual checks after client changes, to reproduce a bug in the browser, and to renew the README screenshots in docs/images. Replaces hand-written tmp-*.spec.ts setups.
---

# browser-check

`browser-check.sh` builds the current client and gateway in a temporary copy, starts them on a free port, plays the scene and cleans up. The owner's running servers are not touched, and no temporary file stays in the repo.

## Steps

1. Write only the scene, into the scratchpad. The helpers come from `apps/web/e2e/table.ts` (read its signatures with `grep -A4 '^export' apps/web/e2e/table.ts`):

   ```ts
   import { expect, test } from "@playwright/test";
   import { deck, playUntil, shot, startVsAi, turn } from "./table";

   test("scene", async ({ page }) => {
     await startVsAi(page, { own: deck("izzet-ral-spells"), ai: deck("mono-green-hydra-landfall") });
     await playUntil([page], async () => (await turn(page)) >= 4);
     await shot(page, "turn-4");
   });
   ```

   Two players: `const { alex, sam } = await startTwoPlayers(browser);` and `playUntil([alex, sam], …)`.
2. Run it (tool timeout 600000 ms):

   ```bash
   cd <repo> && .claude/skills/browser-check/browser-check.sh <scratchpad>/scene.ts <scratchpad>/shots
   ```
   Several `test(…)` in one file run at the same time: put independent scenes into one file instead of several runs.
3. Look at the screenshots with the Read tool, only those that matter. Check facts (counts, texts, classes) with `expect` or `console.log` instead: cheaper than an image.

- `playUntil` gives up after 45 s (`{ timeout }` for longer games), prints each page's prompt and saves `stuck-N.webp`.
- On failure the end of the Playwright output is printed; `gateway.log` and `playwright.log` are in the output directory.
- Headless Chromium hides scrollbars: to look at one, `test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } })`; `deviceScaleFactor: 3` and `locator.screenshot` for small details on a card.
- A missing helper that a second scene would need too belongs in `table.ts`.
- The smoke test itself: copy `apps/web/e2e/two-players.spec.ts` as the scene.
- **A fixed board instead of shuffles:** the scenario files of the gateway tests (`apps/gateway/src/test/resources/scenarios/*.txt`, richer boards in `scenarios/try/`, Forge's puzzle format) work as scenes. Export `FT_START_STATE=<repo>/apps/gateway/src/test/resources/scenarios/<name>.txt` (absolute path) before running `browser-check.sh`; every game then starts from that board, without a mulligan, the bot's seat (`human…` in the file) is the player who created the room. A new file for a scene goes into the scratchpad, not the repo, unless a test uses it too.
- Shuffles are random (the server has no seed, see the backlog entry "Generate the README screenshots"): wait for a condition, not for a certain card, and use a deck that makes it likely.

## README screenshots
- All have a scene in `apps/web/e2e/doc-images.ts`. Take them again with `.claude/skills/browser-check/doc-images.sh <scratchpad>/images` (about a minute plus the build), look at them, and copy only the visibly changed ones to `docs/images/`: every run differs by a few bytes. A changed or new picture means changing the scene there.
- **Pictures of the page on softcapgames.com** (`docs/images/website/`, German and English): `doc-images.sh --website <scratchpad>/website`, scenes in `apps/web/e2e/website-images.ts`. Copy the changed ones without `ground-*` (behind the page itself, `softcapgames-website` has copies), then `npm run website`.
- `--images` as the first argument switches card images on (loads from Scryfall, cached in `~/.forge-table`). Only for these.
- When to renew and what to report: `CLAUDE.md` section 9. Keep file name, scene and size: 1440×900 (`test.use({ viewport: { width: 1440, height: 900 } })`), saved with `shot`. Images are always WebP (owner).
- Use different deck colours in each table image, so that together they show varied backgrounds (owner). Now: `combat` white-green against black-red (style plain), `stack-and-preview` blue-red against white-black (woodblock), `text-cards` blue-black against red-green (star chart, game log open), `commander` green-blue-red against white-black-red (stained glass); in `docs/playing.md` `colours` green-blue against red-white (paper cut), `table-overview` (numbered areas, drawn over the page by the scene) and `stops` white-blue against black-green (plain), `backgrounds` (pixel art, map, manuscript, symbol pattern).
- Full boards come from `FT_START_STATE`, with two players instead of the AI. Traps: the turn number appears only after a turn change, so start in the turn before; whoever passes that turn discards their hand unless they control *Reliquary Tower*; lands that ask to pay 2 life stop the start.
