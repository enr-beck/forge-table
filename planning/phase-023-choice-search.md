# Phase 023 – Search in long choice lists

## Scope
"Choose a land card name" (*Petrified Hamlet*) lists every land Forge knows, "any card name" (*Pithing Needle*) far more. Scrolling through hundreds of buttons to find one name is slow, and drawing them all makes the dialog sluggish.

- **Web:** `ChooseDialog.tsx` gets a search field for long lists.

Out of scope: the format filter ("only cards from Standard") and merging names listed twice; both stay in the backlog (*Format filter for long choice lists*).

## Decisions
- **Web only (owner, 2026-12-19):** the search filters what the client draws, nothing else. Every option keeps Forge's index, so the reply is the same as without the search. The format filter would need a protocol field and waits until the parallel protocol changes are merged.
- **Duplicate names (owner, 2026-12-19):** not merged in this phase; with the search both entries stand right below each other.
- **When and how (backlog entry by the owner):** from 15 options on; case ignored, the name contains the text, names that start with it first, otherwise Forge's order; at most 100 matches drawn, with a note how many there are; title, text, search field and buttons stay in place, only the list scrolls. The field has the focus when the dialog opens.
- **Selection:** in a multi-choice, an option stays selected when the search hides it; the count below the list still shows it.
- **Protocol:** unchanged.

## Work packages
- [x] Web: `ChooseDialog.tsx` (`searchOptions`), `.choose-scroll` in `app.css`, texts in `i18n/de.json` and `en.json`
- [x] Vitest: short list without search, order of matches and reply index, 100-match limit, no matches, hidden selection
- [x] Looked at in the browser (Playwright on a scratch page with the real dialog and 700 options; no gateway: the Forge submodule is not built in the cloud workspace)
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [x] Playwright smoke test still green (CI)
- [x] README screenshots checked (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created and implemented; `check.sh web` green (dialog tests).
- 2026-12-19: Looked at in Chromium with 700 options: the field has the focus, "ham" leaves *Petrified Hamlet*, "card" shows "first 100 of 685"; the dialog keeps its full height, so title and field do not jump while typing, and only the list scrolls.
- 2026-12-19: README screenshots current as far as this phase goes: none of them shows a choice dialog. (Earlier client changes since the images were taken are not this phase's; not checked here.)
- 2026-12-19: CI green (gateway, web, e2e); merged into main at the owner's request (PR 12). Phase done.

## Open items
- Format filter and duplicate names: backlog (*Format filter for long choice lists*).
