import { manaSymbolClass, manaSymbols } from "../game/display.ts";

/** Mana cost as small symbol chips; nothing for Forge's "no cost". */
export function ManaCost({ cost }: { cost: string | null }) {
  const symbols = manaSymbols(cost);
  if (symbols.length === 0) return null;
  return (
    <span className="mana-cost" aria-label={cost ?? ""}>
      {symbols.map((s, i) => (
        <span key={i} className={`mana-symbol mana-symbol--${manaSymbolClass(s)}`}>
          {s}
        </span>
      ))}
    </span>
  );
}
