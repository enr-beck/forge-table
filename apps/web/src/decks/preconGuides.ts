import type { Precon } from "@forge-table/protocol";
import type { Locale } from "../i18n/index.ts";

/** How to play a deck: the plan in one sentence, its key cards, tips for the opening hand and the game. */
export interface DeckGuideTexts {
  readonly plan: string;
  readonly cards: string;
  readonly tips: string;
}

type Guides = Readonly<Record<string, DeckGuideTexts>>;

/** The texts are large and needed only in the dialog of the precon decks, so they are loaded on demand. */
const loaders: Record<Locale, () => Promise<{ default: Guides }>> = {
  de: () => import("../i18n/preconGuides/de.json"),
  en: () => import("../i18n/preconGuides/en.json"),
};

/**
 * Under which name a deck's guide stands in the language files, null for a kind of deck without guides.
 *
 * - Forge's Commander decks: the name without set and year, `Breed Lethality [CM2] [2018]` → `Breed Lethality`. A
 *   reprint has the same cards, so it shares the guide. Not by `source`: Forge lists some among its quest decks.
 * - Decks Forge does not ship (`extra`): the name with the set, `Draconic Fury [GN2]`, as two sets may use one name
 *   for different decks.
 */
export function guideKey(precon: Pick<Precon, "name" | "source" | "set" | "commander">): string | null {
  if (precon.source === "extra") return `${precon.name} [${precon.set}]`;
  return precon.commander ? precon.name.replace(/\s*\[.*$/, "") : null;
}

/** The guide under a `guideKey`, or null if there is none. */
export async function loadPreconGuide(locale: Locale, key: string): Promise<DeckGuideTexts | null> {
  const guides = (await loaders[locale]()).default;
  return Object.hasOwn(guides, key) ? (guides[key] ?? null) : null;
}
