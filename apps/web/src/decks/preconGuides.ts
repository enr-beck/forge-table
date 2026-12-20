import type { Locale } from "../i18n/index.ts";

/** How to play a deck: the plan in one sentence, its key cards, tips for the opening hand and the game. */
export interface DeckGuideTexts {
  readonly plan: string;
  readonly cards: string;
  readonly tips: string;
}

type Guides = Readonly<Record<string, DeckGuideTexts>>;

/** The texts are large and needed only in the dialog of Forge's decks, so they are loaded on demand. */
const loaders: Record<Locale, () => Promise<{ default: Guides }>> = {
  de: () => import("../i18n/preconGuides/de.json"),
  en: () => import("../i18n/preconGuides/en.json"),
};

/** `Breed Lethality [CM2] [2018]` → `Breed Lethality`: a reprint has the same cards, so it shares the guide. */
export function guideKey(preconName: string): string {
  return preconName.replace(/\s*\[.*$/, "");
}

/** The guide of one of Forge's decks, or null if there is none yet. */
export async function loadPreconGuide(locale: Locale, preconName: string): Promise<DeckGuideTexts | null> {
  const guides = (await loaders[locale]()).default;
  const key = guideKey(preconName);
  return Object.hasOwn(guides, key) ? (guides[key] ?? null) : null;
}
