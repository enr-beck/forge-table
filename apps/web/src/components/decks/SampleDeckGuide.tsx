import { useT } from "../../i18n/I18nContext.tsx";
import { DeckGuide } from "./DeckGuide.tsx";

/**
 * How to play a sample deck. The texts are in the language files under `samples.guide.<deck id>.…`, card names
 * marked with `[[…]]`; nothing is shown for a deck without them.
 */
export function SampleDeckGuide({ id }: { id: string }) {
  const t = useT();
  const part = (name: string) => t.optional(`samples.guide.${id}.${name}`, "");
  if (part("plan") === "") return null;
  return <DeckGuide guide={{ plan: part("plan"), cards: part("cards"), tips: part("tips") }} />;
}
