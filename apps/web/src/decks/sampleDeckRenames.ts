/**
 * Sample decks whose file was renamed: old id → new id. Favourites and the wins and losses per deck are stored under
 * `sample:<id>` (also on the gateway, under the personal code), so they are read through this table and keep
 * pointing to the same deck. Entries stay: a browser may come back after months. A deck renamed twice gets the
 * newest id in both entries.
 *
 * 2026-12-23: every sample deck name contains (part of) the name of one of its key cards.
 */
export const RENAMED_SAMPLE_DECKS: Readonly<Record<string, string>> = {
  "abzan-lifegain": "abzan-amalia-lifegain",
  "abzan-lifegain-planeswalkers": "abzan-mentor-planeswalkers",
  "abzan-saga-control": "abzan-galactus-sagas",
  "azorius-artifact-control": "azorius-auracite-control",
  "azorius-control": "azorius-theorist-control",
  "bant-artifact-ramp": "bant-battleship-ramp",
  "bant-draw-tokens": "bant-homunculus-tokens",
  "bant-planeswalker-control": "bant-doubling-season-control",
  "bant-tokens": "bant-felidar-tokens",
  "boros-enchantment-tokens": "boros-windcrag-tokens",
  "boros-flyers": "boros-hellkite-flyers",
  "boros-planeswalker-control": "boros-elspeth-control",
  "colorless-ramp": "colorless-ugin-ramp",
  "dimir-graveyard-midrange": "dimir-uldaros-graveyard",
  "esper-bounce": "esper-pixie-bounce",
  "five-color-changelings": "five-color-voja-changelings",
  "five-color-control": "five-color-lute-control",
  "five-color-shrines": "five-color-temple-shrines",
  "four-color-reanimator": "four-color-bringer-reanimator",
  "golgari-demon-midrange": "golgari-feaster-demons",
  "grixis-planeswalkers": "grixis-pyromancer-planeswalkers",
  "gruul-stompy": "gruul-ouroboroid-stompy",
  "gruul-trample-pump": "gruul-wild-ride-pump",
  "izzet-spells-control": "izzet-ral-spells",
  "jeskai-enchantments": "jeskai-seam-rip-enchantments",
  "jeskai-exile-control": "jeskai-replication-exile",
  "jeskai-planeswalker-tokens": "jeskai-bard-planeswalkers",
  "jeskai-planeswalkers": "jeskai-mentor-planeswalkers",
  "jund-planeswalkers": "jund-garruk-planeswalkers",
  "mardu-planeswalker-control": "mardu-capstone-control",
  "mardu-planeswalker-tokens": "mardu-kaya-tokens",
  "mono-black-demon-control": "mono-black-slasher-control",
  "mono-black-demon-midrange": "mono-black-bloodletter-demons",
  "mono-blue-draw-control": "mono-blue-homunculus-control",
  "mono-green-elves": "mono-green-archdruid-elves",
  "mono-green-landfall": "mono-green-hydra-landfall",
  "mono-red-ramp": "mono-red-chandra-ramp",
  "mono-white-angel-lifegain": "mono-white-lyra-angels",
  "mono-white-hero-auras": "mono-white-ethereal-auras",
  "naya-aggro": "naya-voice-of-victory-aggro",
  "naya-counters": "naya-ouroboroid-counters",
  "naya-counters-aggro": "naya-anim-pakal-counters",
  "naya-legendary-lifegain": "naya-haliya-lifegain",
  "naya-legendary-lifegain-2": "naya-heroic-feast-lifegain",
  "naya-rabbits": "naya-hare-apparent",
  "orzhov-lifegain": "orzhov-amalia-lifegain",
  "rakdos-lizards": "rakdos-gev-lizards",
  "selesnya-counters": "selesnya-gearhulk-counters",
  "simic-counters": "simic-cuboid-counters",
};

const SAMPLE_PREFIX = "sample:";

/** `sample:<old id>` → `sample:<new id>`; every other key stays as it is. */
export function currentDeckKey(key: string): string {
  if (!key.startsWith(SAMPLE_PREFIX)) return key;
  const id = key.slice(SAMPLE_PREFIX.length);
  // hasOwn, so that an id like "constructor" does not find Object's own properties.
  const renamed = Object.hasOwn(RENAMED_SAMPLE_DECKS, id) ? RENAMED_SAMPLE_DECKS[id] : undefined;
  return renamed === undefined ? key : `${SAMPLE_PREFIX}${renamed}`;
}
