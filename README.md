# forge-table

[![CI](https://github.com/enr-beck/forge-table/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/enr-beck/forge-table/actions/workflows/ci.yml)

Play card games with your friends in the browser, using the open-source [Forge](https://github.com/Card-Forge/forge) rules engine. One of you runs it, the others just open a link.

forge-table is meant for private groups of friends, not as a public service.

![Blocking a friend's attack: red arrows show what attacks, blue arrows who blocks, a green glow who still can](docs/images/combat.webp)

| | |
|---|---|
| ![The stack at the left, a card shown large, playable hand cards glowing green](docs/images/stack-and-preview.webp) The stack, and any card shown large | ![First pick of a draft, with Forge's pick scores and its top three tips](docs/images/draft.webp) Draft with friends and AI players |
| ![A Commander game with the commander in the command zone](docs/images/commander.webp) Commander, here with a stained-glass background | ![Deck builder after the draft with the deck Forge suggests](docs/images/deck-builder.webp) Build your deck from your picks, or let Forge suggest one |
| ![The start page with a sample deck chosen](docs/images/start.webp) Choose a deck, then play a friend or the AI | ![A table with text cards and the open game log](docs/images/text-cards.webp) Works without card images too; here with the game log open |

## Features

**Play**
- Against a friend (room with an invite code) or against the Forge AI, in Constructed, Commander, Brawl, Oathbreaker or Tiny Leaders, or without a deck in Momir Basic and MoJhoSto (one against one; all but Constructed and Tiny Leaders also with 3 or 4 players)
- Booster draft and sealed for up to 8 seats, from Forge's sets or a cube (your own card list); the AI takes the empty ones
- Replay a past draft pick by pick: every pack, every pick, every pool
- Deck building from your picks, best of three with sideboarding, standings
- Over 800 preconstructed decks with guides, 54 Standard sample decks, or build and save your own: deck editor with card search, Forge's format check and deck analysis; decks from Moxfield, Archidekt, TappedOut and MTGGoldfish by link
- Lost the connection or reloaded the page? You get your seat back

**At the table**
- Forge knows the rules: playable cards and legal targets light up, the rest is not offered
- Click or drag and drop; arrows show targets, attackers and blockers
- Not sure what to play? Ask Forge's AI for a tip
- Missed something? Forge's game log, filtered to what you may know
- Fewer clicks: automatic mana payment, auto-pass, stops per phase
- Card images with a large preview, or text cards
- Backgrounds in the colours of both decks, in several styles; English and German
- Can be installed as a desktop app with a window of its own (Chrome, Edge, Safari)

**Hosting**
- One script makes your computer reachable for your friends, without an account or router settings
- Hidden cards stay hidden: each browser only gets what its player may see

## Quick start

You need:
- JDK 17 or newer, Maven 3.9+ and Node.js 22+
- about 3 GB of free RAM while playing (Forge loads all its card data)
- on Windows: **Git Bash** for all commands here, with JDK 17 first on `PATH`
- on macOS: [Homebrew](https://brew.sh) installs it all, see [Development on a Mac](docs/development.md#development-on-a-mac)

```bash
git clone --recurse-submodules https://github.com/enr-beck/forge-table.git
cd forge-table
# Cloned without --recurse-submodules? Then load Forge now:
#   git submodule update --init --depth 1 vendor/forge

# Once (and after every Forge update): build Forge. Takes a few minutes.
./scripts/build-forge.sh
npm install

# Start (Ctrl+C stops it)
./scripts/dev.sh
```

Open **http://localhost:5173**, choose a sample deck and press **Play vs AI**. Something not working? See [Troubleshooting](docs/hosting.md#troubleshooting).

## Play with friends

Install [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) once, then:

```bash
cd forge-table
./scripts/host.sh
```

The script prints an address like `https://some-random-words.trycloudflare.com`. Send it to your friends, press **Create room** and send them the invite code too. They need nothing but a browser. The address is new on every start and takes a few minutes until it works. More in [Hosting](docs/hosting.md).

## Documentation

| | |
|---|---|
| [How to play](docs/playing.md) | The table, what the colours mean, blocking, settings, draft and sealed |
| [Hosting and configuration](docs/hosting.md) | Play with friends over the internet, all settings, troubleshooting |
| [Development](docs/development.md) | Project layout, tests, AI-vs-AI games, replaying a draft |
| [Contributing](CONTRIBUTING.md) | Report bugs, suggest features, contribute code |
| [Changelog](CHANGELOG.md) · [Plan](planning/plan.md) · [Ideas](planning/backlog.md) | What is there and what may come |

## Licence

GPL-3.0-or-later, because forge-table embeds Forge (GPL-3.0). See `LICENSE`.

## Fan content notice

forge-table is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. It is not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
The small set symbols beside set names come from the font [Keyrune](https://github.com/andrewgioia/keyrune) by Andrew Gioia (SIL OFL 1.1 and GPL-3.0); all set symbols are trademarks of Wizards of the Coast. The lists of preconstructed decks that Forge does not ship come from [magic-search-engine](https://github.com/taw/magic-search-engine) (MIT License, © Tomasz Wegrzanowski).
forge-table ships no card images; only the screenshots in this README, in the guide and on softcapgames.com show some. The gateway fetches card images from [Scryfall](https://scryfall.com) at run time and caches them locally on the hosting machine; cards are shown as text from Forge's card data when images are off or unavailable. Card images are shown whole and unaltered, so the artist name and copyright line stay visible; a player can choose to see only Scryfall's art crop on the cards, and the large preview then still shows the whole card (Scryfall's image guidelines). Card images and data courtesy of Scryfall; forge-table is not produced by or endorsed by Scryfall.
