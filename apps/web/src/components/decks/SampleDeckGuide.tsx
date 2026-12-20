import { useT } from "../../i18n/I18nContext.tsx";
import { DeckGuide } from "./DeckGuide.tsx";

/**
 * How to play a sample deck. The texts are in the language files under `samples.guide.<deck id>.…`; nothing is
 * shown for a deck without them.
 */
export function SampleDeckGuide({ id }: { id: string }) {
  const t = useT();
  const text = (part: string) => t.optional(`samples.guide.${id}.${part}`, "");
  if (text("plan") === "") return null;
  return <DeckGuide guide={{ plan: text("plan"), cards: text("cards"), tips: text("tips") }} />;
}
