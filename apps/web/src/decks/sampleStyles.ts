/** How a sample deck plays (phase 084), in the order the groups are shown. */
export const SAMPLE_STYLES = ["aggro", "synergy", "planeswalkers", "control", "ramp"] as const;
export type SampleStyle = (typeof SAMPLE_STYLES)[number];

/**
 * Our own sorting of the sample decks, after their guides (`samples.guide.<id>.plan`). aggro = wins by attacking
 * early; synergy = builds an engine or a growing board (tokens, counters, life gain, combo); planeswalkers = wins
 * with a group of planeswalkers; control = answers everything first; ramp = lots of mana for huge spells.
 */
const STYLES: Readonly<Record<string, SampleStyle>> = {
  "abzan-ajani-lifegain": "synergy",
  "abzan-amalia-lifegain": "synergy",
  "abzan-galactus-sagas": "ramp",
  "abzan-mentor-planeswalkers": "planeswalkers",
  "azorius-auracite-control": "control",
  "azorius-elspeth-tokens": "planeswalkers",
  "azorius-theorist-control": "control",
  "bant-battleship-ramp": "ramp",
  "bant-doubling-season-control": "planeswalkers",
  "bant-felidar-tokens": "synergy",
  "bant-homunculus-tokens": "synergy",
  "boros-elspeth-control": "planeswalkers",
  "boros-hellkite-flyers": "aggro",
  "boros-windcrag-tokens": "synergy",
  "colorless-ugin-ramp": "ramp",
  "dimir-kitsune-mill-combo": "synergy",
  "dimir-uldaros-graveyard": "control",
  "esper-pixie-bounce": "synergy",
  "esper-vocalist-blink": "synergy",
  "five-color-lute-control": "control",
  "five-color-temple-shrines": "synergy",
  "five-color-voja-changelings": "aggro",
  "four-color-bringer-reanimator": "synergy",
  "golgari-feaster-demons": "control",
  "golgari-vraska-midrange": "control",
  "grixis-deceit-control": "control",
  "grixis-pyromancer-planeswalkers": "planeswalkers",
  "gruul-ouroboroid-stompy": "aggro",
  "gruul-wild-ride-pump": "aggro",
  "izzet-ral-spells": "control",
  "izzet-stallion-opus": "synergy",
  "jeskai-bard-planeswalkers": "planeswalkers",
  "jeskai-mentor-planeswalkers": "planeswalkers",
  "jeskai-mirrorform-overlords": "synergy",
  "jeskai-replication-exile": "control",
  "jeskai-seam-rip-enchantments": "control",
  "jund-biotech-sacrifice": "synergy",
  "jund-garruk-planeswalkers": "planeswalkers",
  "mardu-capstone-control": "control",
  "mardu-kaya-tokens": "planeswalkers",
  "mono-black-bloodletter-demons": "control",
  "mono-black-slasher-control": "control",
  "mono-blue-homunculus-control": "control",
  "mono-blue-namor-tempo": "control",
  "mono-green-archdruid-elves": "aggro",
  "mono-green-hydra-landfall": "aggro",
  "mono-red-chandra-ramp": "ramp",
  "mono-red-krenko-goblins": "synergy",
  "mono-white-ethereal-auras": "aggro",
  "mono-white-lyra-angels": "synergy",
  "naya-anim-pakal-counters": "aggro",
  "naya-haliya-lifegain": "synergy",
  "naya-hare-apparent": "aggro",
  "naya-heroic-feast-lifegain": "synergy",
  "naya-ouroboroid-counters": "aggro",
  "naya-voice-of-victory-aggro": "aggro",
  "orzhov-amalia-lifegain": "synergy",
  "orzhov-sephiroth-sacrifice": "synergy",
  "rakdos-darklight-graveyard": "aggro",
  "rakdos-gev-lizards": "aggro",
  "selesnya-gearhulk-counters": "aggro",
  "selesnya-harmonizer-landfall": "aggro",
  "simic-avatar-landfall": "aggro",
  "simic-cuboid-counters": "synergy",
  "sultai-doubling-season": "planeswalkers",
  "sultai-mutagen-counters": "synergy",
  "temur-mirrorform-dragons": "ramp",
  "temur-omniscience": "synergy",
};

/** null = a deck nobody has sorted yet (sampleStyles.test.ts notices). */
export function sampleStyle(id: string): SampleStyle | null {
  return STYLES[id] ?? null;
}

/** The items by play style, in the order of SAMPLE_STYLES; those without a style last. Empty groups are left out. */
export function groupByStyle<T extends { readonly id: string }>(
  items: readonly T[],
): { style: SampleStyle | null; items: T[] }[] {
  return [...SAMPLE_STYLES, null]
    .map((style) => ({ style, items: items.filter((item) => sampleStyle(item.id) === style) }))
    .filter((g) => g.items.length > 0);
}
