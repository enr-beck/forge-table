// What softcapgames.com says about Forge Table: texts, pictures and highlights, in docs/website/.
//   node scripts/website.mjs          writes docs/website/ (after changes here, in docs/images/ or to the sample decks)
//   node scripts/website.mjs --check  fails if docs/website/ is out of date (part of npm test)
// Forge Table runs nowhere in public, so the website reads the files from the main branch every night. The format is
// described in the README of softcapgames-website.
// Pictures: docs/images/website/, taken with .claude/skills/browser-check/doc-images.sh --website. Card images only show in
// screenshots of the game (owner, 2027-01-01), never on their own, and `notice` says whose they are.
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { versionsOf } from "./changelog.mjs";

const root = new URL("../", import.meta.url);
const out = new URL("docs/website/", root);
const decks = readdirSync(new URL("decks/", root)).filter((file) => file.endsWith(".txt")).length;
// Every preconstructed deck has a guide, so they are counted there; decks with the same name share one. Rounded down to hundreds.
const guides = JSON.parse(readFileSync(new URL("apps/web/src/i18n/preconGuides/en.json", root), "utf8"));
const precons = Math.floor(Object.keys(guides).length / 100) * 100;

const TEXTS = {
  de: {
    text: "Ein Tisch für Sammelkartenspiele mit Freunden, und die freie Engine Forge kennt die Regeln. Einer von euch startet ihn auf dem eigenen Rechner, die anderen öffnen nur einen Link.",
    facts: [
      "Kartenspiel mit eigenen Decks oder als Draft",
      "Mit Freunden oder gegen die KI",
      "Zum Selbstbetreiben, für private Runden",
    ],
    alt: "Startseite von Forge Table vor einer Vulkanlandschaft: Deck wählen, dann mit Freunden, gegen die KI oder einen Draft spielen.",
    // The top of the page is a game table: the two halves, the prompt and the turn
    table: { opponent: "Deine Freunde", you: "Du", prompt: "Du hast Priorität.", turn: "Zug 1" },
    titles: { news: "Spiel-Log: Neu im Spiel" },
    notice:
      "Forge Table ist ein inoffizieller Fan-Inhalt, erlaubt nach der Fan Content Policy von Wizards of the Coast. Von Wizards weder genehmigt noch unterstützt. Teile des verwendeten Materials sind Eigentum von Wizards of the Coast. ©Wizards of the Coast LLC. Kartenbilder über Scryfall. Scryfall steht nicht hinter diesem Projekt.",
    features: [
      {
        title: "Forge kennt die Regeln",
        tag: "Regelwerk",
        value: "§",
        text: "Was du spielen darfst, leuchtet. Pfeile zeigen Ziele, Angreifer und Blocker. Was nicht geht, wird gar nicht erst angeboten.",
      },
      {
        title: "Einer startet, alle spielen",
        tag: "Verbindung",
        value: "1 Link",
        text: "Ein Skript macht deinen Rechner für die Runde erreichbar, ohne Konto und ohne Einstellungen am Router. Die anderen brauchen nur den Link und den Einladungscode.",
      },
      {
        title: `Über ${precons} fertige Decks`,
        tag: "Sammlung",
        value: `${precons}+`,
        text: `Preconstructed Decks seit 1995, jedes mit Anleitung, und ${decks} Beispieldecks. Oder dein eigenes: aus dem Deckeditor oder per Link, etwa von Moxfield.`,
      },
      {
        title: "Draft und Sealed",
        tag: "Turnier",
        value: "8 Plätze",
        text: "Für bis zu acht Plätze, aus einem Set oder einem eigenen Cube. Freie Plätze übernimmt die KI.",
      },
      {
        title: "Auch zu dritt und zu viert",
        tag: "Runde",
        value: "2–4",
        text: "Commander, Brawl und Oathbreaker spielt ihr mit bis zu vier Leuten. Wer zusehen will, sieht mit dem Einladungscode zu.",
      },
      {
        title: "Handkarten bleiben geheim",
        tag: "Geheimnis",
        value: "?",
        text: "Jeder Browser bekommt nur, was die Person davor sehen darf. Und wer die Verbindung verliert, bekommt den eigenen Platz zurück.",
      },
    ],
    events: {
      title: "Ein Abend, drei Phasen",
      text: "Vom ersten Pick bis zum letzten Angriff.",
      pictures: {
        draft: {
          title: "Ziehen",
          text: "Ein Draft mit Freunden, freie Plätze übernimmt die KI. Auf Wunsch bewertet Forge jede Karte und empfiehlt drei.",
          caption: "Der erste Pick eines Drafts mit Forges Wertungen",
        },
        stack: {
          title: "Ausspielen",
          text: "Der Stapel zeigt, was gleich passiert, das Spiel-Log, was schon war. Hier mit Textkarten, denn Bilder sind kein Muss.",
          caption: "Ein Tisch mit Textkarten, Stapel und offenem Spiel-Log",
        },
        combat: {
          title: "Kämpfen",
          text: "Rote Pfeile greifen an, blaue blocken. Grün leuchtet, wer noch blocken kann.",
          caption: "Ein Kampf mit drei Angreifern und zwei Blockern",
        },
      },
    },
    gallery: {
      title: "Elf Stile für deinen Tisch",
      text: "Jede Hälfte des Tisches zeigt eine Landschaft in den Farben des Decks. Den Stil sucht jeder selbst aus.",
      more: "Oder zufällig: jedes Spiel ein anderer",
      pictures: {
        plain: "Schlicht",
        woodblock: "Holzschnitt",
        pixels: "Pixel-Art",
        map: "Alte Landkarte",
        glass: "Buntglas",
        stars: "Sternkarte",
        papercut: "Scherenschnitt",
        manuscript: "Buchmalerei",
        nouveau: "Jugendstil",
        watercolor: "Aquarell",
        blueprint: "Blaupause",
      },
    },
    highlights: {
      "0.5.0": {
        title: "Version 0.5.0: Intro und stabilere Partien",
        text: "Zum Start läuft das Intro von Soft Cap Games. Partien zu dritt und zu viert warten nicht mehr auf jemanden, der schon ausgeschieden ist.",
      },
      "0.4.0": {
        title: "Version 0.4.0: Tutorial und deutsche Kartennamen",
        text: "Ein Tutorial für den Einstieg, deutsche Kartennamen, 205 weitere fertige Decks mit Anleitung und Kartenvorschläge für deinen Commander.",
      },
      "0.3.0": {
        title: "Version 0.3.0: Cube-Draft und neuer Deckeditor",
        text: "Draft aus dem eigenen Cube, Momir Basic, ein Deckeditor mit Filtern und Analyse, Decks per Link und eine Statistik für jedes Deck.",
      },
      "0.2.0": {
        title: "Version 0.2.0: Commander, Deckbau und Rätsel",
        text: "Commander, Brawl und Oathbreaker mit bis zu vier Leuten, ein Deckeditor, 375 Rätsel gegen die KI, Zuschauer und Hilfe beim Draft.",
      },
      "0.1.0": {
        title: "Version 0.1.0: der erste Tisch",
        text: "Kartenspiele mit Freunden im Browser, gegen die KI oder als Draft mit eigenem Deckbau.",
      },
    },
  },
  en: {
    text: "A table for trading card games with friends, and the open-source engine Forge knows the rules. One of you starts it on their own computer, the others just open a link.",
    facts: [
      "Card game with your own decks or as a draft",
      "With friends or against the AI",
      "Self-hosted, for private groups",
    ],
    alt: "Start page of Forge Table in front of a volcanic landscape: choose a deck, then play with friends, against the AI or a draft.",
    table: { opponent: "Your friends", you: "You", prompt: "You have priority.", turn: "Turn 1" },
    titles: { news: "Game log: new in the game" },
    notice:
      "Forge Table is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Card images courtesy of Scryfall. Forge Table is not produced by or endorsed by Scryfall.",
    features: [
      {
        title: "Forge knows the rules",
        tag: "Rulebook",
        value: "§",
        text: "Whatever you may play lights up. Arrows show targets, attackers and blockers. What is not allowed is not even offered.",
      },
      {
        title: "One starts it, everyone plays",
        tag: "Connection",
        value: "1 link",
        text: "One script makes your computer reachable for your group, without an account or router settings. The others only need the link and the invite code.",
      },
      {
        title: `Over ${precons} ready-made decks`,
        tag: "Collection",
        value: `${precons}+`,
        text: `Preconstructed decks since 1995, each with a guide, and ${decks} sample decks. Or your own: from the deck editor or by link, for example from Moxfield.`,
      },
      {
        title: "Draft and sealed",
        tag: "Tournament",
        value: "8 seats",
        text: "For up to eight seats, from a set or from your own cube. The AI takes the empty ones.",
      },
      {
        title: "For three or four, too",
        tag: "Group",
        value: "2–4",
        text: "Commander, Brawl and Oathbreaker work with up to four people. With the invite code, others can watch.",
      },
      {
        title: "Hidden cards stay hidden",
        tag: "Secret",
        value: "?",
        text: "Each browser only gets what its player may see. And if you lose the connection, you get your seat back.",
      },
    ],
    events: {
      title: "One evening, three phases",
      text: "From the first pick to the last attack.",
      pictures: {
        draft: {
          title: "Draw",
          text: "A draft with friends, and the AI takes the empty seats. If you like, Forge rates every card and recommends three.",
          caption: "The first pick of a draft with Forge's scores",
        },
        stack: {
          title: "Play",
          text: "The stack shows what happens next, the game log what has happened. Here with text cards, because it works without pictures too.",
          caption: "A table with text cards, the stack and the open game log",
        },
        combat: {
          title: "Fight",
          text: "Red arrows attack, blue ones block. A green glow shows who can still block.",
          caption: "A combat with three attackers and two blockers",
        },
      },
    },
    gallery: {
      title: "Eleven styles for your table",
      text: "Each half of the table shows a landscape in the colours of the deck. Everybody picks their own style.",
      more: "Or at random: a new one every game",
      pictures: {
        plain: "Plain",
        woodblock: "Woodblock print",
        pixels: "Pixel art",
        map: "Old map",
        glass: "Stained glass",
        stars: "Star chart",
        papercut: "Paper cut",
        manuscript: "Illuminated manuscript",
        nouveau: "Art Nouveau",
        watercolor: "Watercolour",
        blueprint: "Blueprint",
      },
    },
    highlights: {
      "0.5.0": {
        title: "Version 0.5.0: intro and steadier games",
        text: "The intro of Soft Cap Games plays at the start. Games of three or four no longer wait for someone who is already out.",
      },
      "0.4.0": {
        title: "Version 0.4.0: tutorial and German card names",
        text: "A tutorial for new players, German card names, 205 more ready-made decks with guides, and card suggestions for your commander.",
      },
      "0.3.0": {
        title: "Version 0.3.0: cube drafts and a new deck editor",
        text: "Drafts from your own cube, Momir Basic, a deck editor with filters and analysis, decks from links, and statistics for every deck.",
      },
      "0.2.0": {
        title: "Version 0.2.0: Commander, deck building and puzzles",
        text: "Commander, Brawl and Oathbreaker with up to four people, a deck editor, 375 puzzles against the AI, spectators and help while drafting.",
      },
      "0.1.0": {
        title: "Version 0.1.0: the first table",
        text: "Card games with friends in the browser, against the AI or as a draft with your own deck building.",
      },
    },
  },
};

// Width and height from the header of a WebP file
function sizeOf(data, name) {
  const kind = data.toString("latin1", 8, 16);
  if (kind === "WEBPVP8X") return { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
  if (kind === "WEBPVP8 ") return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
  throw new Error(`${name}: unknown WebP format`);
}

const files = new Map();
function picture(name, alt, folder = "docs/images/website/") {
  const file = `${name}.webp`;
  const data = readFileSync(new URL(folder + file, root));
  files.set(file, data);
  return { file, ...sizeOf(data, file), alt };
}

// Released versions, newest first: '## [0.2.0] - 2026-12-22'
const releases = versionsOf(readFileSync(new URL("CHANGELOG.md", root), "utf8"))
  .filter(({ day }) => day)
  .map(({ version, day }) => ({ version, time: `${day}T12:00:00Z` }));

function pageOf(language) {
  const { alt, events, gallery, highlights, ...rest } = TEXTS[language];
  return {
    ...rest,
    picture: picture("start", alt, "docs/images/"),
    screens: [],
    events: {
      ...events,
      pictures: Object.entries(events.pictures).map(([name, texts]) => ({
        ...picture(`${name}-${language}`, texts.caption),
        ...texts,
      })),
    },
    gallery: {
      ...gallery,
      pictures: Object.entries(gallery.pictures).map(([style, caption]) => ({
        ...picture(`look-${style}`, caption),
        caption,
      })),
    },
    highlights: releases
      .filter(({ version }) => highlights[version])
      .slice(0, 3)
      .map(({ version, time }) => ({ time, ...highlights[version] })),
  };
}

const page = {
  format: 1,
  updated: releases[0].time,
  languages: ["de", "en"],
  de: pageOf("de"),
  en: pageOf("en"),
};
files.set("page.json", Buffer.from(JSON.stringify(page, null, 2) + "\n"));

if (process.argv.includes("--check")) {
  // Line ends do not count, git changes them on Windows
  const same = (file, data) => {
    const url = new URL(file, out);
    if (!existsSync(url)) return false;
    const there = readFileSync(url);
    return file.endsWith(".json") ? there.toString().replaceAll("\r\n", "\n") === data.toString() : there.equals(data);
  };
  const old = [...files].filter(([file, data]) => !same(file, data)).map(([file]) => file);
  if (old.length) {
    console.error(`ERROR docs/website is out of date (${old.join(", ")}), run: node scripts/website.mjs`);
    process.exit(1);
  }
  console.log("docs/website is up to date");
} else {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [file, data] of files) writeFileSync(new URL(file, out), data);
  console.log(`${fileURLToPath(out)}: ${files.size - 1} pictures, updated ${page.updated}`);
}
