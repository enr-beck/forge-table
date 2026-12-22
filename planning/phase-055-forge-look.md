# Phase 055 – Look "Forge" for start page, dialogs and buttons

## Scope
The start page was one long form and dialogs and buttons were flat browser defaults. The owner asked for a nicer look
and chose direction A "Forge" (warm, gold, embossed metal) from two mock-up directions on 2026-12-21.

- **Palette:** warm dark brown surfaces, gold accent, light-from-above and darker-edge colours, all in `theme.css`.
- **Buttons and fields:** embossed secondary buttons, gold primary, red danger, new `button--ghost` and `button--icon`;
  hover brightens, pressing sinks in; fields with an inset shadow and a gold ring on focus; checkboxes, radios and
  sliders in gold (`accent-color`).
- **Dialogs:** gold rim, Cinzel title with a gilded line, `ModalHead` with a close cross for the dialogs the player
  closes (settings, Forge's decks, sample decks, deck cards, puzzles), footer that sticks to the bottom of long
  dialogs, short fade-in (off with reduced motion), `modal--confirm` for short questions (concede, draw offer).
- **Start page:** hero with the plains landscape (`SingleLandscape`), title and tagline, a panel with name and deck;
  the deck text list folded into `<details>`; game mode as a segmented control (real radio inputs, visually hidden);
  one tile each for friends, AI (marked as the main way in) and draft, smaller tiles for replay and puzzles.

Out of scope: the game table itself (it only picks up the new palette, buttons and dialogs), the lobby and the deck
editor layouts, custom select arrows.

## Decisions
- **Font:** Cinzel 700 for display headings only, bundled with `@fontsource/cinzel` (OFL), not loaded from Google;
  body text stays the system font so the table's text widths do not change.
- **Close cross instead of a footer "Close":** the existing button moves into the head with the same accessible name,
  so tests and screen readers find one "Close", not two.
- **Deck text list folded away:** most players pick a saved or sample deck; the guide, legality and colours stay
  visible under the choice. The e2e helper `openStart` opens the fold before filling the list.
- **Protocol:** unchanged.

## Work packages
- [x] Web: palette and new variables in `theme.css`, buttons, fields, dialogs, start page; texts in `de.json` and
  `en.json` (`start.deckHeading`, `start.deckEdit`, `start.friendsHint`)
- [x] Playwright helper `openStart` opens the folded deck list
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: `start.webp` renewed

## Status log
- 2026-12-21: Phase created after the owner chose direction A from the design mock-ups. Web tests 493 passed; start
  page, Forge's decks, settings, narrow window, table and concede dialog checked with `browser-check`.
- 2026-12-21: PR 73 merged. Second round "more atmosphere": the owner chose glow and deck colours (over ornaments and
  texture) from screenshots of three variants. Hero landscape in the deck's colours (`DeckLandscape`, colours from
  `DeckTextFacts.onColors`), rising sparks (`Embers`, hidden with reduced motion), gold title gradient, warm glow on
  primary buttons, dialogs and the AI tile. `start.webp` renewed.
- 2026-12-21: Settings popup divided into four pages (owner: too long by now): *Game*, *Cards*, *Table*, *Sound &
  language*, as tabs with a fixed popup height; the last page is kept in `sessionStorage` (`settingsPages.ts`). A new
  setting goes on the page of its topic. No README screenshot shows the settings.
- 2026-12-21: Settings popup widened to 60rem on the owner's wish, settings in two columns where there is room; at
  1440×900 no page scrolls.
- 2026-12-22: Room lobby (play with friends) in the same look, following the draft lobby (42ec666): gilded header with
  mode badge and invite code, players and deck side by side (2:3, stacked below 56rem), seats as cards with initial or AI
  head and a status pill (`lobby__seat--ready|deck|choosing|away`), free seats dashed and slowly glowing (off with
  reduced motion). `TileIcon` moved to its own file. `Lobby.test.tsx` new. Screenshots current: no README image shows
  the room.

## Open items
- The table screenshots in `docs/images/` (combat, stack-and-preview, text-cards, commander, stops, …) now show the
  new header font and buttons. They need card images (`doc-images.sh --images`, Scryfall), which the cloud
  workspace cannot reach: renew them on the owner's machine before the next tag.
