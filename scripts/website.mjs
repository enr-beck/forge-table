// What softcapgames.com says about Forge Table: texts, pictures and highlights, in docs/website/.
//   node scripts/website.mjs          writes docs/website/ (after changes here, in docs/images/ or to the sample decks)
//   node scripts/website.mjs --check  fails if docs/website/ is out of date (part of npm test)
// Forge Table runs nowhere in public, so the website reads the files from the main branch every night. The format is
// described in the README of softcapgames-website.
// Pictures: only those without card images, because the artwork belongs to Wizards of the Coast.
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { versionsOf } from "./changelog.mjs";

const root = new URL("../", import.meta.url);
const out = new URL("docs/website/", root);
const decks = readdirSync(new URL("decks/", root)).filter((file) => file.endsWith(".txt")).length;

const TEXTS = {
  de: {
    text: "Ein Tisch für Sammelkartenspiele mit Freunden, und die freie Engine Forge kennt die Regeln. Einer von euch startet ihn auf dem eigenen Rechner, die anderen öffnen nur einen Link.",
    facts: [
      "Kartenspiel mit eigenen Decks oder als Draft",
      "Mit Freunden oder gegen die KI",
      "Zum Selbstbetreiben, für private Runden",
    ],
    alt: "Startseite von Forge Table vor einer Vulkanlandschaft: Deck wählen, dann mit Freunden, gegen die KI oder einen Draft spielen.",
    features: [
      {
        title: "Forge kennt die Regeln",
        text: "Was du spielen darfst, leuchtet. Pfeile zeigen Ziele, Angreifer und Blocker. Was nicht geht, wird gar nicht erst angeboten.",
      },
      {
        title: "Einer startet, alle spielen",
        text: "Ein Skript macht deinen Rechner für die Runde erreichbar, ohne Konto und ohne Einstellungen am Router. Die anderen brauchen nur den Link und den Einladungscode.",
      },
      {
        title: `${decks} Beispieldecks`,
        text: "Oder dein eigenes: aus dem Deckeditor mit Kartensuche oder per Link von Moxfield, Archidekt, TappedOut und MTGGoldfish.",
      },
      {
        title: "Draft und Sealed",
        text: "Für bis zu acht Plätze, aus einem Set oder einem eigenen Cube. Freie Plätze übernimmt die KI.",
      },
      {
        title: "Auch zu dritt und zu viert",
        text: "Commander, Brawl und Oathbreaker spielt ihr mit bis zu vier Leuten. Wer zusehen will, sieht mit dem Einladungscode zu.",
      },
      {
        title: "Handkarten bleiben geheim",
        text: "Jeder Browser bekommt nur, was die Person davor sehen darf. Und wer die Verbindung verliert, bekommt den eigenen Platz zurück.",
      },
    ],
    gallery: {
      title: "Bilder sind kein Muss",
      text: "Der Tisch zeigt Karten auf Wunsch auch als Text. Was bisher geschah, steht im Spielprotokoll.",
      pictures: { "text-cards": "Ein Tisch mit Textkarten und offenem Spielprotokoll" },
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
    features: [
      {
        title: "Forge knows the rules",
        text: "Whatever you may play lights up. Arrows show targets, attackers and blockers. What is not allowed is not even offered.",
      },
      {
        title: "One starts it, everyone plays",
        text: "One script makes your computer reachable for your group, without an account or router settings. The others only need the link and the invite code.",
      },
      {
        title: `${decks} sample decks`,
        text: "Or your own: from the deck editor with card search, or by link from Moxfield, Archidekt, TappedOut and MTGGoldfish.",
      },
      {
        title: "Draft and sealed",
        text: "For up to eight seats, from a set or from your own cube. The AI takes the empty ones.",
      },
      {
        title: "For three or four, too",
        text: "Commander, Brawl and Oathbreaker work with up to four people. With the invite code, others can watch.",
      },
      {
        title: "Hidden cards stay hidden",
        text: "Each browser only gets what its player may see. And if you lose the connection, you get your seat back.",
      },
    ],
    gallery: {
      title: "Works without pictures",
      text: "If you like, the table shows cards as text. The game log has everything that happened so far.",
      pictures: { "text-cards": "A table with text cards and the open game log" },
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
function picture(name, alt) {
  const file = `${name}.webp`;
  const data = readFileSync(new URL(`docs/images/${file}`, root));
  files.set(file, data);
  return { file, ...sizeOf(data, file), alt };
}

// Released versions, newest first: '## [0.2.0] - 2026-12-22'
const releases = versionsOf(readFileSync(new URL("CHANGELOG.md", root), "utf8"))
  .filter(({ day }) => day)
  .map(({ version, day }) => ({ version, time: `${day}T12:00:00Z` }));

function pageOf(language) {
  const { alt, gallery, highlights, ...rest } = TEXTS[language];
  return {
    ...rest,
    picture: picture("start", alt),
    screens: [],
    gallery: {
      ...gallery,
      pictures: Object.entries(gallery.pictures).map(([name, caption]) => ({
        ...picture(name, caption),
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
