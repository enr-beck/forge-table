import type { Precon } from "@forge-table/protocol";
import type { Locale } from "../i18n/index.ts";

/** How to play a deck: the plan in one sentence, its key cards, tips for the opening hand and the game. */
export interface DeckGuideTexts {
  readonly plan: string;
  readonly cards: string;
  readonly tips: string;
}

export type Guides = Readonly<Record<string, DeckGuideTexts>>;

/** The texts are large and needed only in the dialog of the precon decks, so they are loaded on demand. */
const loaders: Record<Locale, () => Promise<{ default: Guides }>> = {
  de: () => import("../i18n/preconGuides/de.json"),
  en: () => import("../i18n/preconGuides/en.json"),
};

/**
 * A deck's guide, or null if there is none. Looked up in this order:
 *
 * 1. Name with set, `Draconic Fury [GN2]`, as two sets may use one name for different decks: all decks Forge does not
 *    ship (`extra`), and Forge's `Grave Danger [TOR]`, which is not the Commander deck *Grave Danger*.
 * 2. Name alone, without the set and year in the names of Forge's Commander decks: `Breed Lethality [CM2] [2018]` →
 *    `Breed Lethality`. A reprint has the same cards, so it shares the guide.
 */
export function findGuide(guides: Guides, precon: Pick<Precon, "name" | "set">): DeckGuideTexts | null {
  const keys = [`${precon.name} [${precon.set}]`, precon.name.replace(/\s*\[.*$/, "")];
  const key = keys.find((k) => Object.hasOwn(guides, k));
  return key === undefined ? null : (guides[key] ?? null);
}

/** All guides in the player's language. */
export async function loadPreconGuides(locale: Locale): Promise<Guides> {
  return (await loaders[locale]()).default;
}

/** The guide of a deck in the player's language, or null if there is none. */
export async function loadPreconGuide(
  locale: Locale,
  precon: Pick<Precon, "name" | "set">,
): Promise<DeckGuideTexts | null> {
  return findGuide(await loadPreconGuides(locale), precon);
}
