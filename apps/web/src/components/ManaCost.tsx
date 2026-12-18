import { Fragment } from "react";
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

/**
 * Forge text with mana symbols drawn as chips, e.g. "Pay Mana Cost: {1}{R}" during payment.
 * Formatting only: the text and the remaining cost come from Forge's prompt.
 */
export function ManaText({ text }: { text: string }) {
  const parts = text.split(/(\{[^}]+\})/g);
  return (
    <>
      {parts.map((part, i) => {
        const symbol = /^\{([^}]+)\}$/.exec(part)?.[1];
        return symbol === undefined ? (
          <Fragment key={i}>{part}</Fragment>
        ) : (
          <span key={i} className={`mana-symbol mana-symbol--${manaSymbolClass(symbol)}`} aria-label={part}>
            {symbol}
          </span>
        );
      })}
    </>
  );
}
