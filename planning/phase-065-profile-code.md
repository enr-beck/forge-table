# Phase 065 – Settings and decks under a personal code

## Scope
Browsers keep settings and decks per address, and the tunnel address is new on every start: everything was gone each time.

- **Gateway:** keeps a player's settings and decks in a file under a secret code.
- **Web:** *Settings → General → Your personal code*: create, enter, copy, stop; syncs on its own afterwards. Link on the start page while there is no code.

Out of scope: accounts with a password, restoring a lost code, a fixed address (stays in the backlog).

## Decisions
- **Owner:** a personal code kept by the gateway, not a fixed address or only export/import.
- **Name plus code** (owner, 2026-12-22, rather than a password or a bare user name): `Enrico-K7QM-3XPD-9RTV`. It works like a user name, but the name at the table is public, so the random part is the key. The gateway knows only that part (12 characters, about 59 bits) and stores only its hash.
- **Protocol:** unchanged. `/profile` is plain HTTP like the card images, because decks with notes can exceed `FT_MAX_MESSAGE_BYTES`. The gateway stores the entries unread.
- **What is kept:** `PROFILE_KEYS` (`apps/web/src/profile/merge.ts`): the popup's settings (`SETTING_KEYS`, phase 063), name and choices of the start page, decks, favourites, stops, solved puzzles, game log open or closed. No session tokens, and not where panels were dragged (phase 064): that depends on the screen. A setting added to `SETTING_KEYS` is included by itself.
- **Two devices:** three-way merge per entry against what browser and gateway last had in common; lists (decks, favourites, solved puzzles) item by item, a change of a deck counts more than its deletion. The gateway refuses a save based on an old revision (409), then the browser merges again.
- **The browser's storage stays the source** the client reads and writes. Without a code or gateway nothing changes.

## Work packages
- [x] Gateway: `ProfileStore`, `ProfileRoutes`, settings, `ProfileRoutesTest`
- [x] Web: merge, sync, settings section, link on the start page, texts, tests
- [x] `docs/playing.md`, `docs/hosting.md`, `docs/development.md`, `.env.example`, `CHANGELOG.md`
- [x] README screenshots checked: `start.webp` renewed (link below the name), the others unaffected

## Status log
- 2026-12-22: Phase created on top of phase 063 (PR 96, not merged yet): it needs `SETTING_KEYS` and the page *General*.
- 2026-12-22: Built; Vitest, `ProfileRoutesTest` and a browser scene (create at 1440 px, enter in an empty browser at 390 px, change there, reload here) green. Main with the repaired CI (PR 97) merged in.

## Open items
- To try by hand (nothing shows at the table, so there is no scenario): `./scripts/dev.sh`, create a code at http://localhost:5173, then enter it in a private window.
