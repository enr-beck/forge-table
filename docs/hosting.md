# Hosting and configuration

- [Host a game for friends](#host-a-game-for-friends) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting)

## Host a game for friends

Your friends play in their browser from home; your computer runs Forge. A free [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) makes it reachable: no account, no router settings, your machine is not opened to the network (the gateway keeps listening on `127.0.0.1`).

Once: install [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/), and run `./scripts/build-forge.sh` (see the [README](../README.md#quick-start)). Then, in a terminal (on Windows: Git Bash) with `npm`, `mvn`, JDK 17 and `cloudflared` on `PATH`:

```bash
cd forge-table
./scripts/host.sh
```

The script builds the web client and the gateway, opens the tunnel, starts the gateway (it now also serves the web client, page and WebSocket on port 8080) and prints an address like `https://some-random-words.trycloudflare.com`. Send it to your friends; you play at the same address or at http://localhost:8080. Create a room and send the invite code as well.

- The address is new on **every** start. Browsers keep settings and decks per address; with a [personal code](playing.md#settings) (*Settings → General*) you and your friends get them back at the new one.
- Want the game in a window of its own? [Install it as an app](playing.md#settings) from http://localhost:8080: that address stays the same, the tunnel address does not.
- Your computer must stay on and the script running while you play. **Ctrl+C** stops tunnel and gateway.
- Anyone with the address reaches the start page, but only someone with the invite code gets into your room.
- A new address needs a few minutes (so far 2 to 7) before it works. The script prints it at once and then reports **"reachable now"**; until then the browser shows "not found".

## Configuration

The gateway reads environment variables with the prefix `FT_`; see [`.env.example`](../.env.example) for all settings and defaults. The web client reads `VITE_*` variables; see `apps/web/.env.example`.

Card images (phase 009):

| Setting | Default | Meaning |
|---|---|---|
| `FT_IMAGES_ENABLED` | `true` | `false` = no images for anybody; the clients show text cards. |
| `FT_IMAGE_CACHE_DIR` | `~/.forge-table/image-cache` | Where downloaded images are kept (`~` = your home directory). Safe to delete. |
| `FT_SCRYFALL_MIN_INTERVAL_MS` | `100` | Least time between two requests to Scryfall (Scryfall asks for 50–100 ms). |
| `FT_IMAGE_TIMEOUT_SECONDS` | `15` | Timeout for connecting to Scryfall and per image. |
| `FT_IMAGE_MAX_BYTES` | `2000000` | Largest image accepted from Scryfall. |
| `FT_IMAGE_RETRY_SECONDS` | `600` | An image that failed to download is not tried again before this. |

Players' settings and decks under a personal code (phase 065):

| Setting | Default | Meaning |
|---|---|---|
| `FT_PROFILES_ENABLED` | `true` | `false` = settings and decks stay in the players' browsers only. |
| `FT_PROFILE_DIR` | `~/.forge-table/profiles` | One JSON file per player. **Back it up**; deleting a file deletes that player's profile. The file name is the hash of the code, so you cannot look a code up. |
| `FT_MAX_PROFILES` | `100` | Most profiles; delete old files to make room. |
| `FT_PROFILE_MAX_BYTES` | `2000000` | Largest profile in bytes (a deck with notes is a few thousand). |

Tips (phase 020):

| Setting | Default | Meaning |
|---|---|---|
| `FT_TIP_TIMEOUT_MS` | `2000` | Milliseconds Forge's AI may think about a tip; the game waits meanwhile (normally well under 100 ms). |

Slow connections:

| Setting | Default | Meaning |
|---|---|---|
| `FT_MAX_SEND_QUEUE_BYTES` | `4000000` | Most bytes that may wait to be sent to one browser, e.g. on a phone that fell asleep. With more, its connection is closed; the browser connects again and gets the current state. The others at the table never wait for it. |

End of a game:

| Setting | Default | Meaning |
|---|---|---|
| `FT_GAME_THREAD_WAIT_SECONDS` | `10` | A concede waits until Forge waits for a player, and "next game" until Forge has finished the last game; after this many seconds it goes ahead anyway. Normally well under a second. |
| `FT_MAX_PERMANENTS` | `500` | Most permanents one player may have. With more the game ends in a draw; at more than half everybody at the table is warned. Protects the other games: tokens that double each other (*Doubling Season*) can otherwise fill the memory. Measured in one test game: up to about 270 turns stay fast, around 525 a full round takes several seconds. |
| `FT_MAX_COUNTERS` | `1000000` | Most counters of one kind (+1/+1, loyalty, …) on one card. With more the game ends in a draw, without a warning before, because such counters double at once. Forge handles every counter added on its own, so counters that double each other (*Doubling Season*) could keep a game busy for hours. |

Spectators (phase 051):

| Setting | Default | Meaning |
|---|---|---|
| `FT_MAX_SPECTATORS` | `4` | Most people watching one room at the same time. |

Booster draft (phase 010):

| Setting | Default | Meaning |
|---|---|---|
| `FT_DRAFT_DEFAULT_SET` | `FDN` | Set a new draft starts with (Forge edition code); the host can choose another. |
| `FT_DRAFT_DEFAULT_SEATS` | `8` | Seats a new draft starts with (2–8); seats nobody takes become AI drafters. |
| `FT_DRAFT_PICK_TIMER_SECONDS` | `0` | Seconds per pick before Forge's AI picks for a player; `0` = no timer. |
| `FT_MAX_DRAFTS` | `4` | Most drafts at the same time. |
| `FT_MAX_CUBE_CARDS` | `2000` | Most cards in a player's own cube list. |
| `FT_MAX_DRAFT_REPLAYS` | `2` | Most draft replays (**Replay a draft**) running at the same time; more get `replay_busy`. |
| `FT_CARD_SEARCH_LIMIT` | `60` | Most cards one answer of the deck editor's card search returns; the editor asks for one page of what fits on the screen, the next page when it is turned to. |
| `FT_MAX_DECK_CARDS` | `1000` | Most cards in a deck, main deck, sideboard and commander together. Protects the other games: Forge keeps every card of a running game in memory. |
| `FT_DECK_LINKS_ENABLED` | `true` | `false` = nobody can load a deck from a link. When on, the gateway asks Moxfield, Archidekt, TappedOut or MTGGoldfish for the deck. |
| `FT_MAX_DECK_LINKS` | `4` | Most decks being loaded from links at the same time. |
| `FT_EDHREC_ENABLED` | `true` | `false` = the gateway never asks edhrec.com. When on, it asks for a commander Forge has no card suggestions for, when a player wants them. EDHREC has no official interface, so this may stop working at any time. |
| `FT_EDHREC_CACHE_DIR` | `~/.forge-table/edhrec` | Where its answers are kept, one small file per commander. |
| `FT_EDHREC_CACHE_DAYS` | `30` | After this many days a commander is asked for again. |

For tests and visual checks only:

| Setting | Default | Meaning |
|---|---|---|
| `FT_START_STATE` | empty | Path to a Forge game-state file (the format of Forge's puzzles, e.g. `src/test/resources/scenarios/modal-spell.txt`). Every game then starts from that board instead of shuffled decks. Leave it empty when you host for friends. |
| `FT_SCENARIO_GUIDE` | `false` | With `FT_START_STATE`: the web client starts that board against the AI as soon as it connects and shows the guide from the file's comment lines at the table (`scripts/dev.sh --scenario` sets it). Leave it off when you host for friends. |
| `FT_SCENARIO_DIR` | empty | Folder with Forge game-state files for two players. The web client then offers them in a list on the start page and starts the chosen one against the AI (`scripts/dev.sh --scenarios` sets it to the boards to play by hand). Leave it empty when you host for friends. |

Each image is downloaded once and then served from the cache to every player. The gateway only fetches images of cards it has itself sent in a game state (no open proxy).

## Troubleshooting

| Problem | Fix |
|---|---|
| `Could not find artifact forge:forge:pom:${revision}` or other missing `forge:*` artifacts | Run `./scripts/build-forge.sh` (again after every submodule update). |
| `build-forge.sh`: `vendor/forge is empty` (before: `grep: pom.xml: No such file or directory`) | The repository was cloned without `--recurse-submodules`. Run `git submodule update --init --depth 1 vendor/forge`, then `./scripts/build-forge.sh` again. |
| Compile errors in the gateway after a Forge update | `mvn -q clean test`: without `clean`, Maven keeps classes built against the old Forge. |
| The badge never says "Connected" | Open `http://localhost:5173`, not `127.0.0.1`, or add your origin to `FT_ALLOWED_ORIGINS`. Is the gateway running? |
| Port 8080 still in use after stopping the gateway (Windows) | Stopping Maven leaves the gateway's `java.exe` running. PowerShell: `Get-NetTCPConnection -LocalPort 8080 -State Listen \| % { Stop-Process -Id $_.OwningProcess }` |
| The tunnel address shows "not found" | A new address needs a few minutes; wait for "reachable now". |
| Draft: "No free seat in a draft with this code" | The code is wrong, or the draft has already started (nobody can join a running draft). |
| Best of three: *Next game* does nothing | The next game starts when both players pressed *Next game* ("Waiting for the other player …"). If the opponent has left, the match is over. |
| Sideboard dialog comes back with an error | Forge did not accept the deck (e.g. fewer than 40 cards); move cards back into the deck. |
| **Replay a draft** shows `replay_running` | A draft with the same seed is still in its lobby or picking on this gateway, or a sealed event with this seed is still open. Replay it after the last pick, or once everybody has left the sealed event. |
| Draft replay says "DIFFERENT", or the browser replay warns that it comes out differently | The log was made with another Forge version (packs and AI picks come from Forge's data and code). Replay with the Forge version of the draft. |
| Card images missing (text cards only) | Is **Card images** in the settings switched on, and `FT_IMAGES_ENABLED` not `false`? Can the gateway's machine reach `api.scryfall.com` (proxy, firewall)? Is `FT_IMAGE_CACHE_DIR` writable? The gateway log says "Card image … not available" with the reason; a failed image is retried after `FT_IMAGE_RETRY_SECONDS`. |

More environment problems with cause and workaround: [`planning/learnings.md`](../planning/learnings.md).
