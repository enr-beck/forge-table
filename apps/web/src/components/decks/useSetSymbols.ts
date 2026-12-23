import { useEffect, useState } from "react";
import { loadSetSymbols } from "../../decks/setSymbols.ts";

const NONE: ReadonlyMap<string, string> = new Map();

/** The set symbols, empty until they are loaded; without them the lists show the set's name only. */
export function useSetSymbols(): ReadonlyMap<string, string> {
  const [symbols, setSymbols] = useState(NONE);
  useEffect(() => {
    let current = true;
    loadSetSymbols().then(
      (loaded) => current && setSymbols(loaded),
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);
  return symbols;
}
