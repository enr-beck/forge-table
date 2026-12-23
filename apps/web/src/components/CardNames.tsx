import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { CardState } from "@forge-table/protocol";
import {
  fetchGermanNames,
  germanName,
  germanNamesInLog,
  germanNamesInText,
  type CardNameLanguage,
  type GermanNames,
} from "../game/cardNames.ts";

/** Card names in the language of the setting "Card names" (phase 081). */
export interface CardNames {
  /** True while German names are shown (switched on and loaded). */
  readonly german: boolean;
  /** The name to show for a card's English name. */
  readonly of: (name: string) => string;
  /** A text from Forge with the names in it that carry a card id (before logText takes the ids out). */
  readonly inText: (text: string) => string;
  /** A line of the game log; visible = names of the cards on the table (germanNamesInLog). */
  readonly inLog: (text: string, visible: ReadonlySet<string>) => string;
}

const ENGLISH: CardNames = { german: false, of: (name) => name, inText: (text) => text, inLog: (text) => text };

const CardNamesContext = createContext<CardNames>(ENGLISH);

export function useCardNames(): CardNames {
  return useContext(CardNamesContext);
}

/**
 * Loads the German names once they are wanted. Until then, and if it fails, the names stay English; it is tried again
 * on the next page load or when the setting is switched on again.
 */
export function CardNamesProvider({
  language,
  load = fetchGermanNames,
  children,
}: {
  language: CardNameLanguage;
  load?: () => Promise<GermanNames>;
  children: ReactNode;
}) {
  const [names, setNames] = useState<GermanNames | null>(null);
  const wanted = language === "de" && names === null;
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    load().then(
      (loaded) => {
        if (current) setNames(loaded);
      },
      (error: unknown) => console.warn(error),
    );
    return () => {
      current = false;
    };
  }, [wanted, load]);
  const value = useMemo<CardNames>(
    () =>
      language === "de" && names !== null
        ? {
            german: true,
            of: (name) => germanName(names, name),
            inText: (text) => germanNamesInText(names, text),
            inLog: (text, visible) => germanNamesInLog(names, text, visible),
          }
        : ENGLISH,
    [language, names],
  );
  return <CardNamesContext.Provider value={value}>{children}</CardNamesContext.Provider>;
}

/**
 * The German name over the printed English one on an image of the whole card; nothing where both are the same, and
 * nothing on a split card, whose two names are printed sideways. The
 * mana cost beside it and the artist line at the bottom stay free (Scryfall's image guidelines).
 */
export function CardNameBand({ card: { name, layout } }: { card: Pick<CardState, "name" | "layout"> }) {
  const names = useCardNames();
  if (name === null || layout === "split" || names.of(name) === name) return null;
  return (
    <span className="card-name-band" aria-hidden="true">
      {/* At least as wide as the printed name, so nothing of it shows. A custom property is not in CSSProperties. */}
      <span className="card-name-band__name" style={{ "--printed-letters": name.length } as CSSProperties}>
        {names.of(name)}
      </span>
    </span>
  );
}
