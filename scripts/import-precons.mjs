// Collects the preconstructed decks Forge does not ship (phase 084) into apps/gateway/src/main/resources/precons.json,
// and the product each of Forge's own quest decks is (kind, set, year; Forge says only some of it). Run by hand, e.g. after a Forge update:
//   curl -sSLo /tmp/decks.json https://raw.githubusercontent.com/taw/magic-search-engine/master/data/decks.json
//   node scripts/import-precons.mjs /tmp/decks.json
// Source of the lists: https://github.com/taw/magic-search-engine (MIT License, (c) Tomasz Wegrzanowski).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const quest = join(root, "vendor/forge/forge-gui/res/quest");
const out = join(root, "apps/gateway/src/main/resources/precons.json");

/** Product type in the source → our kind (PreconKind in packages/protocol). Other products are not decks to play. */
const KINDS = {
  "Commander Deck": "commander",
  "Duel Deck": "duel",
  "Premium Deck": "duel",
  "World Championship Deck": "tournament",
  "Pro Tour Deck": "tournament",
  "Challenger Deck": "challenger",
  "Pioneer Challenger Deck": "challenger",
  "Event Deck": "challenger",
  "Modern Event Deck": "challenger",
  "Theme Deck": "theme",
  "MTGO Theme Deck": "theme",
  "Intro Pack": "intro",
  "Clash Pack": "intro",
  "Planeswalker Deck": "starter",
  "Welcome Deck": "starter",
  "Starter Kit": "starter",
  "Game Night Deck": "starter",
  "Guild Kit": "starter",
  "Arena Starter Deck": "starter",
};
/** Only to recognise Forge's decks: these products stay out of our list. */
const FORGE_ONLY = new Set(["MTGO Theme Deck", "Welcome Deck", "Guild Kit", "Arena Starter Deck"]);
/** From this share of equal cards on, two lists are the same product (a few lists differ by a card or two). */
const SAME = 0.9;

/** Card names as Forge's files and the source both spell them: front face, letters and digits only. */
const key = (name) =>
  name
    .split("//")[0]
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
const count = (cards) => {
  const counts = new Map();
  for (const c of cards) counts.set(key(c.name), (counts.get(key(c.name)) ?? 0) + c.count);
  return counts;
};
const size = (counts) => [...counts.values()].reduce((a, b) => a + b, 0);
const similarity = (a, b) => {
  let equal = 0;
  for (const [name, n] of a) equal += Math.min(n, b.get(name) ?? 0);
  return equal / Math.max(size(a), size(b));
};

function forgeDecks(folder) {
  return readdirSync(join(quest, folder)).map((file) => {
    const cards = [];
    let section = "";
    let commander = false;
    let name = file.replace(/\.dck$/, "");
    for (const line of readFileSync(join(quest, folder, file), "utf8").split(/\r?\n/)) {
      if (line.startsWith("[")) {
        section = line.trim().toLowerCase();
        commander ||= section === "[commander]";
      } else if (section === "[metadata]" && line.startsWith("Name=")) name = line.slice(5).trim();
      else if (section === "[main]" || section === "[commander]") {
        const card = /^(\d+)\s+([^|]+)/.exec(line);
        if (card) cards.push({ name: card[2], count: Number(card[1]) });
      }
    }
    return { name, folder, commander, counts: count(cards) };
  });
}

const products = JSON.parse(readFileSync(process.argv[2], "utf8"))
  .filter((p) => KINDS[p.type] !== undefined)
  .map((p) => {
    // Tokens and advertising cards are listed in the sideboard, marked as "token".
    const main = p.cards["Main Deck"] ?? [];
    const commander = p.cards.Commander ?? [];
    return {
      ...p,
      main,
      commander,
      side: (p.cards.Sideboard ?? []).filter((c) => !c.token),
      counts: count([...main, ...commander]),
    };
  })
  .sort((a, b) => a.release_date.localeCompare(b.release_date) || a.name.localeCompare(b.name));
const forge = [...forgeDecks("precons"), ...forgeDecks("commanderprecons")];

const productInfo = (p) => ({
  kind: KINDS[p.type],
  set: p.set_code.toUpperCase(),
  setName: p.set_name,
  year: Number(p.release_date.slice(0, 4)),
});
const forgeDecksInfo = {};
for (const deck of forge.filter((d) => d.folder === "precons")) {
  const best = products
    .map((p) => ({ info: productInfo(p), same: similarity(deck.counts, p.counts) }))
    .reduce((a, b) => (b.same > a.same ? b : a));
  // The few without a twin in the source are the welcome decks of Core Set 2019 and an old beginners' deck.
  const info = best.same >= SAME ? best.info : { kind: "starter", set: null, setName: null, year: null };
  // Four Commander decks lack their commander in these files, so they can only be played as 100-card decks.
  if (info.kind === "commander" && !deck.commander) info.kind = "other";
  forgeDecksInfo[deck.name] = info;
}

const lines = (cards) => {
  const counts = new Map();
  for (const c of cards) counts.set(c.name, (counts.get(c.name) ?? 0) + c.count);
  return [...counts].map(([name, n]) => `${n} ${name}`);
};
const added = [];
for (const p of products) {
  // Half decks and packs to combine are left out: a deck has at least 60 cards.
  if (FORGE_ONLY.has(p.type) || size(p.counts) < 60) continue;
  if ([...forge, ...added].some((d) => similarity(d.counts, p.counts) >= SAME)) continue;
  added.push(p);
}
const decks = added.map((p) => ({
  name: p.name,
  ...productInfo(p),
  deck: [
    ...lines(p.main),
    ...(p.side.length > 0 ? ["Sideboard", ...lines(p.side)] : []),
    ...(p.commander.length > 0 ? ["Commander", ...lines(p.commander)] : []),
  ],
}));

const source = "https://github.com/taw/magic-search-engine (MIT License, Copyright (c) 2015-2023 Tomasz Wegrzanowski)";
writeFileSync(out, `${JSON.stringify({ source, forgeDecks: forgeDecksInfo, decks }, null, 1)}\n`);
const tally = {};
for (const d of decks) tally[d.kind] = (tally[d.kind] ?? 0) + 1;
console.log(`${decks.length} decks added`, tally);
const ids = decks.map((d) => `${d.set} ${d.name}`);
console.log(
  "same set and name:",
  ids.filter((id, i) => ids.indexOf(id) !== i),
);
