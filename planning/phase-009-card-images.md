# Phase 009 – Card images

## Scope
Cards were text only. Real card images make the table readable at a glance and remove the awkward rotated text of tapped cards (phase 004).

- **Gateway:** image identity from Forge, image proxy `GET /img/{id}` with disk cache and one rate limiter for Scryfall, `FT_IMAGE*` settings.
- **Protocol:** `imageKey` on `CardState` and `StackItemState`, version 7.
- **Web:** card image with text fallback, own card back, large preview on hover, setting *Card images*.

Out of scope: art-crop or other image sizes, other languages than the edition's default, prefetching a whole deck, images for card choices that are not in the game state (e.g. library search lists show text labels as before).

## Decisions
- **Image identity from Forge:** the gateway takes Forge's image key (`CardStateView.getImageKey(viewers)` with this player as viewer, e.g. `c:Grizzly Bears|M10|1`, `…$alt` for back faces, `t:…` for tokens) and turns it into a Scryfall URL with Forge's own builders (`ImageUtil.getScryfallDownloadUrl` / `getScryfallTokenDownloadUrl`, edition `getScryfallCode`/`getTokensCode`/`getCardsLangCode`) in `ScryfallUrls`. Deviation from "call Forge's fetcher": `forge.util.ImageFetcher.fetchImage` must run on the GUI thread, remembers every key it saw in static sets that are never cleared (a second call for the same token returns nothing), checks Forge's own cache directory and also tries Forge's own image server. `ScryfallUrls` mirrors only its Scryfall branch (~60 lines, no rules logic). `CdnUuidCache` is not used: it needs Forge's bulk set sync; the API URL redirects to the CDN anyway.
- **Opaque image ids on the wire:** `imageKey` is the first 32 hex characters of SHA-256 of Forge's key. Stable across restarts (so `/img/{id}` can be cached by browsers for a year, `immutable`), reveals nothing, and is the only thing that ever reaches the file system (`<cache>/<id>.img`): no path traversal possible. `ImageRegistry` remembers id → URL for ids the gateway handed out; `/img/{id}` serves only those, or files already in the cache (written by this gateway earlier). No open proxy.
- **Hidden information:** `imageKey` is null whenever `name` is (Forge's `mayView`), and also for face-down cards, even your own: the real face is never sent (same rule as for the alternate state). Face-down and hidden cards show forge-table's own CSS card back (`theme.css` colours). `HiddenInfoTest` checks both on every state of a real game.
- **Stack:** `StackItemState.imageKey` (source card, same rules) – a second field beyond the proposal, because stack source cards are not part of any zone list in the state; the stack shows a small thumbnail and the preview on hover.
- **Rate limiting:** one `MinIntervalLimiter` for all downloads (default 100 ms between requests, `FT_SCRYFALL_MIN_INTERVAL_MS`); concurrent misses for the same id download once (lock per id). Failed downloads are not retried for `FT_IMAGE_RETRY_SECONDS`. Answers must be JPEG/PNG (magic bytes) and at most `FT_IMAGE_MAX_BYTES`. `ScryfallDownloader` refuses any URL not starting with `https://api.scryfall.com/`; redirects to the CDN are followed (https only). Headers: `User-Agent: forge-table/<version>` (version from `pom.xml` via a filtered resource), `Accept: image/jpeg,image/png;q=0.9,*/*;q=0.5`. No extra rate limit on `/img` itself: misses are bounded by the ids the gateway handed out.
- **Image guidelines (Scryfall):** images are shown whole (`object-fit: contain`), never cropped, recoloured or watermarked. Badges sit over the art box, not over the artist/copyright line; current P/T and loyalty get a badge at the P/T box. README credits Scryfall. Since 2026-12-21 (owner, without a phase) the setting *Cards show* offers only the artwork instead: Scryfall's own `art_crop` file (`/img/{id}?crop=art`, cached as `<id>-art.img`) in our text face, not a cut from the whole card; preview and overlay keep the whole card with artist and copyright.
- **Cache location:** `~/.forge-table/image-cache` (`FT_IMAGE_CACHE_DIR`, `~` expanded by `Config`), outside the repo and `target/`, so `mvn clean` keeps it.
- **Tests without network:** gateway tests use fake downloaders (`ImageCacheTest`, `ImageRouteTest`, `GameHarness`); the Playwright smoke test starts the gateway with `FT_IMAGES_ENABLED=false`.
- **Protocol:** version 7: `CardState.imageKey`, `StackItemState.imageKey` (both sides, fixtures, contract test, `HiddenInfoTest`). If `main` has moved past 6 by merge time, renumber then.

## Work packages
- [x] Gateway: `images` package (`ScryfallUrls`, `ImageRegistry`, `ImageCache`, `MinIntervalLimiter`, `ScryfallDownloader`, `CardImages`), `/img/{id}` route, `ViewProjector` image ids, config + `.env.example` + JUnit tests
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, version 7
- [x] Web: image face with text fallback, card back, preview, stack thumbnails, setting; texts in `i18n/de.json` and `en.json`, colours via `theme.css`; Vitest
- [x] Playwright smoke test still green (images off there)
- [x] `CHANGELOG.md`, README (play, settings, troubleshooting, fan content notice + Scryfall credit)

## Status log
- 2026-12-18: Phase created.
- 2026-12-18: Gateway and protocol done; first CI run: all gateway tests green except a path-traversal assertion (Jetty answers 400 for `%2F` before our route; test accepts 400/404 now). `HiddenInfoTest` confirms visible cards of the sample decks get Scryfall image ids through Forge's keys.
- 2026-12-18: Web done; Vitest 125/125 green. Visual check with a fake image (Playwright, temporary page, not committed): images, level badges on tapped cards, card back with ring, preview on hover, text mode unchanged.
- 2026-12-18: CI green on `phase-009-card-images` (run 50389886342): gateway tests 45 s, AI vs AI 12 s, web 7 s, Playwright smoke test 12 s. PR against `main` opened, not merged.
- 2026-12-18: `main` (phase 008 input gate) merged into the branch, conflict in `Seat.createGui` resolved keeping both; CI green. Phase done; merged into `main` at the owner's request.

## Open items
- Try it once against the real Scryfall on the owner's machine (the cloud workspace cannot reach Scryfall): first game fills the cache, check the log for "Card image … not available".
- Cache size is not limited; a full game uses a few MB. Add a cleanup only if it ever matters.
- Cards in choice dialogs that are not in the state (library search) still show text labels; images there would need an `imageKey` on `ChoiceOption`.
- Preview on touch devices: long press is not handled; cards with an action open no preview on tap.
