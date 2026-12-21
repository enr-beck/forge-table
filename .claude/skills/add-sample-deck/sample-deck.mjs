// The parts of sample-deck.sh that need no Forge: tidy a pasted list, write the deck file, compare decks, look up
// card texts in Forge's card scripts, check the guide texts. Called by sample-deck.sh only.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const decksDir = join(repo, "decks");
const cardsDir = join(repo, "vendor/forge/forge-gui/res/cardsfolder");
const PARTS = ["plan", "cards", "tips"];
/** About the longest guide texts so far (en and de), so the start page stays compact. */
const MAX_LENGTH = { plan: 160, cards: 360, tips: 340 };
/** From this share of equal cards (main deck, with copies) on, two decks count as similar. */
const SIMILAR = 0.5;

/** Names of the colour combinations, by letters in the order WUBRG: the optional first part of a deck's name. */
const COLOR_NAMES = {
  "": "colorless",
  W: "mono-white", U: "mono-blue", B: "mono-black", R: "mono-red", G: "mono-green",
  WU: "azorius", UB: "dimir", BR: "rakdos", RG: "gruul", WG: "selesnya",
  WB: "orzhov", UR: "izzet", BG: "golgari", WR: "boros", UG: "simic",
  WUB: "esper", UBR: "grixis", BRG: "jund", WRG: "naya", WUG: "bant",
  WBG: "abzan", WUR: "jeskai", UBG: "sultai", WBR: "mardu", URG: "temur",
  WUBRG: "five-color",
};

const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");
const deckIds = () =>
  readdirSync(decksDir)
    .filter((f) => f.endsWith(".txt"))
    .map((f) => f.slice(0, -4))
    .sort();
const displayName = (id) => id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

/** { main, side, commander }: Map of card name to copies. Reads Arena, MTGO and plain lists. */
function parse(text) {
  const deck = { main: new Map(), side: new Map(), commander: new Map() };
  let current = deck.main;
  let about = false;
  for (const raw of text.split("\n")) {
    let line = raw.trim();
    if (line === "" || line.startsWith("#") || line.startsWith("//")) continue;
    const header = line.replace(/:$/, "").toLowerCase();
    if (header === "about") {
      about = true; // Arena: "About", then "Name <deck name>"
      continue;
    }
    if (about && line.startsWith("Name ")) continue;
    if (["deck", "main", "mainboard"].includes(header)) {
      about = false;
      current = deck.main;
      continue;
    }
    if (header === "sideboard") {
      current = deck.side;
      continue;
    }
    if (["commander", "signature spell"].includes(header)) {
      current = deck.commander;
      continue;
    }
    let target = current;
    if (/^SB:\s*/i.test(line)) {
      target = deck.side;
      line = line.replace(/^SB:\s*/i, "");
    }
    const match = /^(\d+)\s*[xX]?\s+(.+)$/.exec(line);
    if (!match) fail(`not a deck entry ("<copies> <card name>"): ${raw}`);
    const name = match[2]
      .replace(/\s+\*[A-Z]+\*$/, "") // foil mark
      .replace(/\s+\([A-Za-z0-9]{2,6}\)(\s+\S+)?$/, "") // set and collector number
      .trim();
    target.set(name, (target.get(name) ?? 0) + Number(match[1]));
  }
  return deck;
}

function colorName(letters = "") {
  const key = [..."WUBRG"].filter((c) => letters.includes(c)).join("");
  return COLOR_NAMES[key] ?? "four-color";
}

const lines = (cards) => [...cards].map(([name, count]) => `${count} ${name}`);
const total = (cards) => [...cards.values()].reduce((a, b) => a + b, 0);

function body(deck) {
  const side = deck.side.size > 0 ? ["", "Sideboard", ...lines(deck.side)] : [];
  return [...lines(deck.main), ...side].join("\n") + "\n";
}

function readList(path) {
  const deck = parse(read(path));
  if (deck.commander.size > 0) fail("deck with a commander: sample decks are only offered in Constructed");
  if (deck.main.size === 0) fail("no cards in the main deck");
  return deck;
}

function similar(path) {
  const deck = readList(path);
  console.log(`== Size: ${total(deck.main)} main deck, ${total(deck.side)} sideboard`);
  console.log(`== Similar sample decks (from ${SIMILAR * 100}% equal main deck cards)`);
  const found = deckIds()
    .map((id) => {
      const other = parse(read(join(decksDir, `${id}.txt`))).main;
      let same = 0;
      for (const [name, count] of deck.main) same += Math.min(count, other.get(name) ?? 0);
      return { id, share: same / Math.max(total(deck.main), total(other)) };
    })
    .sort((a, b) => b.share - a.share);
  const close = found.filter((f) => f.share >= SIMILAR);
  for (const f of close) console.log(`SIMILAR ${f.id}: ${Math.round(f.share * 100)}%`);
  if (close.length === 0) console.log(`none (closest: ${found[0]?.id}, ${Math.round((found[0]?.share ?? 0) * 100)}%)`);
}

/** Forge's card script for a name: files are named after the card, with the second face appended. */
function script(name) {
  const file = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ \/\/ /g, "_")
    .replace(/['’,.!?":()]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  const front = name.split(" // ")[0];
  for (const dir of [join(cardsDir, file[0]), join(cardsDir, "upcoming")]) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (!f.startsWith(file)) continue;
      const text = read(join(dir, f));
      if (text.split("\n").includes(`Name:${front}`)) return text;
    }
  }
  return null;
}

function cards(path) {
  const deck = readList(path);
  const weak = [];
  for (const [title, part] of [
    ["Main deck", deck.main],
    ["Sideboard", deck.side],
  ]) {
    console.log(`== ${title}`);
    for (const [name, count] of part) {
      const text = script(name);
      if (text === null) {
        console.log(`${count} ${name} | no card script found`);
        continue;
      }
      const faces = text.split(/\nALTERNATE\n/).map((face) => {
        const field = (key) => new RegExp(`^${key}:(.*)$`, "m").exec(face)?.[1] ?? "";
        const size = field("PT") || (field("Loyalty") && `loyalty ${field("Loyalty")}`);
        return [field("Name"), field("ManaCost"), field("Types"), size, field("Oracle").replaceAll("\\n", " / ")]
          .filter((x) => x !== "" && x !== "no cost")
          .join(" | ");
      });
      console.log(`${count} ${faces.join("  //  ")}`);
      // Forge keeps these cards out of decks it builds for the AI, as the AI plays them badly.
      if (/^AI:RemoveDeck:All/m.test(text)) weak.push(name);
    }
  }
  console.log(`== Cards Forge's AI cannot play well: ${weak.join(", ") || "none"}`);
}

function add(path, id, format, source, ...options) {
  // --name "<Name>": display name in line 1 when it should differ from the id (several files may share a name).
  const n = options.indexOf("--name");
  const name = n >= 0 ? options[n + 1] : displayName(id);
  if (!name || name.includes(" - ")) fail(`name "${name ?? ""}" is empty or contains " - "`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail(`id "${id}" is not kebab-case`);
  const file = join(decksDir, `${id}.txt`);
  if (existsSync(file) && !options.includes("--replace")) fail(`decks/${id}.txt exists (overwrite it with --replace)`);
  const text = `# ${name} - ${format}\n# Source: ${source}\n${body(readList(path))}`;
  writeFileSync(file, text);
  console.log(`written: decks/${id}.txt`);
}

/**
 * Card markup in guide texts (as apps/web/src/decks/cardMentions.ts): [[Name]] or [[shown text|Name]]. The client
 * shows the card on hover over a marked name.
 */
const MARKUP = /\[\[([^[\]|]+?)(?:\|([^[\]|]+?))?\]\]/g;
/** The cards a guide text marks, each once. */
const marked = (text) => [...new Set([...text.matchAll(MARKUP)].map((m) => (m[2] ?? m[1]).trim()))];
/** The text as shown, without markup. */
const shown = (text) => text.replace(MARKUP, (_, a) => a.trim());
/** Deck card names in the text outside markup: probably forgotten markup. */
function unmarked(text, names) {
  const rest = text.replace(MARKUP, " ");
  return names.filter((name) => {
    const front = name.split(" // ")[0];
    const escaped = front.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "u").test(rest);
  });
}

function verify(only) {
  const problems = [];
  const texts = Object.fromEntries(
    ["en", "de"].map((lang) => [lang, JSON.parse(read(join(repo, `apps/web/src/i18n/${lang}.json`)))]),
  );
  const ids = deckIds();
  if (only !== undefined && !ids.includes(only)) fail(`decks/${only}.txt does not exist`);
  const expected = ids.flatMap((id) => PARTS.map((part) => `samples.guide.${id}.${part}`));
  for (const lang of ["en", "de"]) {
    const keys = Object.keys(texts[lang]).filter((k) => k.startsWith("samples.guide."));
    for (const k of expected) if (!keys.includes(k)) problems.push(`${lang}.json: ${k} is missing`);
    for (const k of keys) if (!expected.includes(k)) problems.push(`${lang}.json: ${k} has no deck`);
    if (problems.length === 0 && keys.join() !== expected.join()) problems.push(`${lang}.json: guides not sorted by deck`);
  }
  for (const id of only === undefined ? ids : [only]) {
    const text = read(join(decksDir, `${id}.txt`));
    const [first, second] = text.split("\n");
    if (!/^# \S.*? - \S/.test(first)) problems.push(`${id}: first line is not "# <Name> - <format>"`);
    if (!/^# Source: \S/.test(second)) problems.push(`${id}: second line is not "# Source: …"`);
    const deck = parse(text);
    const names = [...new Set([...deck.main.keys(), ...deck.side.keys()])];
    for (const part of PARTS) {
      const [en, de] = ["en", "de"].map((lang) => texts[lang][`samples.guide.${id}.${part}`] ?? "");
      for (const [lang, t] of [["en", en], ["de", de]]) {
        const length = shown(t).length;
        if (length > MAX_LENGTH[part]) problems.push(`${id}.${part} (${lang}): ${length} characters, at most ${MAX_LENGTH[part]}`);
        if (/\[\[|\]\]|\|/.test(shown(t))) problems.push(`${id}.${part} (${lang}): broken [[…]] markup`);
        const strangers = marked(t).filter((n) => !names.includes(n));
        if (strangers.length > 0) problems.push(`${id}.${part} (${lang}): marked but not in the deck: ${strangers.join(", ")}`);
        const forgotten = unmarked(t, names);
        if (forgotten.length > 0) problems.push(`${id}.${part} (${lang}): not marked with [[…]]: ${forgotten.join(", ")}`);
      }
      const inEn = marked(en).filter((n) => names.includes(n));
      const inDe = marked(de).filter((n) => names.includes(n));
      const differ = [...inEn.filter((n) => !inDe.includes(n)), ...inDe.filter((n) => !inEn.includes(n))];
      if (differ.length > 0) problems.push(`${id}.${part}: named in only one language: ${differ.join(", ")}`);
      if (part === "cards" && inEn.length < 2) problems.push(`${id}.cards: names fewer than 2 cards of the deck`);
    }
  }
  const count = /^- (\d+) .*sample decks/m.exec(read(join(repo, "README.md")))?.[1];
  if (Number(count) !== ids.length) problems.push(`README.md: says ${count} sample decks, decks/ has ${ids.length}`);
  for (const p of problems) console.log(`PROBLEM ${p}`);
  console.log(problems.length === 0 ? `ok (${only ?? `${ids.length} decks`})` : `${problems.length} problem(s)`);
  if (problems.length > 0) process.exit(1);
}

const [command, ...args] = process.argv.slice(2);
if (command === "tidy") process.stdout.write(body(readList(args[0])));
else if (command === "color-name") console.log(`COLOR NAME ${colorName(args[0])}`);
else if (command === "similar") similar(args[0]);
else if (command === "cards") cards(args[0]);
else if (command === "add") add(...args);
else if (command === "verify") verify(args[0]);
else fail(`unknown command ${command}`);
