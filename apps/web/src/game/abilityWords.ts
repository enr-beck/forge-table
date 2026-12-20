/**
 * Ability words (Landfall, Threshold, ...) in a card's text from Forge (phase 045). They have no rules meaning of
 * their own, so Forge neither lists nor explains them as keywords; the preview explains the common ones
 * from the language files (`abilityWord.<id>`). Display only: what the ability does is still the card's text.
 */

/** Printed ability word in lower case → id of its explanation. */
const ENTRIES = [
  ["adamant", "adamant"],
  ["addendum", "addendum"],
  ["alliance", "alliance"],
  ["battalion", "battalion"],
  ["bloodrush", "bloodrush"],
  ["celebration", "celebration"],
  ["channel", "channel"],
  ["chroma", "chroma"],
  ["cohort", "cohort"],
  ["constellation", "constellation"],
  ["converge", "converge"],
  ["corrupted", "corrupted"],
  ["council's dilemma", "councilsDilemma"],
  ["coven", "coven"],
  ["delirium", "delirium"],
  ["descend 4", "descend4"],
  ["descend 8", "descend8"],
  ["domain", "domain"],
  ["eerie", "eerie"],
  ["eminence", "eminence"],
  ["enrage", "enrage"],
  ["fateful hour", "fatefulHour"],
  ["fathomless descent", "fathomlessDescent"],
  ["ferocious", "ferocious"],
  ["flurry", "flurry"],
  ["formidable", "formidable"],
  ["grandeur", "grandeur"],
  ["hellbent", "hellbent"],
  ["heroic", "heroic"],
  ["imprint", "imprint"],
  ["inspired", "inspired"],
  ["join forces", "joinForces"],
  ["kinship", "kinship"],
  ["landfall", "landfall"],
  ["lieutenant", "lieutenant"],
  ["magecraft", "magecraft"],
  ["max speed", "maxSpeed"],
  ["metalcraft", "metalcraft"],
  ["morbid", "morbid"],
  ["pack tactics", "packTactics"],
  ["paradox", "paradox"],
  ["parley", "parley"],
  ["radiance", "radiance"],
  ["raid", "raid"],
  ["rally", "rally"],
  ["revolt", "revolt"],
  ["secret council", "secretCouncil"],
  ["spell mastery", "spellMastery"],
  ["strive", "strive"],
  ["survival", "survival"],
  ["sweep", "sweep"],
  ["tempting offer", "temptingOffer"],
  ["threshold", "threshold"],
  ["undergrowth", "undergrowth"],
  ["valiant", "valiant"],
  ["void", "void"],
  ["will of the council", "willOfTheCouncil"],
] as const;

export type AbilityWordId = (typeof ENTRIES)[number][1];

const ABILITY_WORDS: ReadonlyMap<string, AbilityWordId> = new Map(ENTRIES);

export interface AbilityWord {
  /** As printed on the card, e.g. "Landfall". */
  readonly title: string;
  readonly id: AbilityWordId;
}

/** An ability word starts a paragraph of the text and is followed by a dash: "Landfall — Whenever ...". */
const AT_PARAGRAPH = /(?:^|\n)[ \t•]*([A-Za-z][A-Za-z' ]*?(?: \d+)?)[ \t]+[—–-][ \t]/g;

/** The known ability words in a card's text, in order, each once. */
export function abilityWords(text: string | null): AbilityWord[] {
  if (!text) return [];
  const found: AbilityWord[] = [];
  for (const match of text.matchAll(AT_PARAGRAPH)) {
    const title = (match[1] ?? "").trim();
    const id = ABILITY_WORDS.get(title.toLowerCase());
    if (id !== undefined && !found.some((w) => w.id === id)) found.push({ title, id });
  }
  return found;
}
