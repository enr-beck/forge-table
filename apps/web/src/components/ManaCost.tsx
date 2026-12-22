import { Fragment, type CSSProperties } from "react";
import { manaSymbolClass, manaSymbols } from "../game/display.ts";

/** Mana cost as small symbol chips; nothing for Forge's "no cost". */
export function ManaCost({ cost }: { cost: string | null }) {
  const symbols = manaSymbols(cost);
  if (symbols.length === 0) return null;
  return (
    <span className="mana-cost" aria-label={cost ?? ""}>
      {symbols.map((s, i) => (
        <ManaSymbol key={i} symbol={s} />
      ))}
    </span>
  );
}

/**
 * Forge text with mana symbols drawn as chips, e.g. "Pay Mana Cost: {1}{R}" during payment, or {T} and costs in a
 * card's rules text. Formatting only: the text comes from Forge.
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
          <ManaSymbol key={i} symbol={symbol} label={part} />
        );
      })}
    </>
  );
}

/** The colour variable of one side of a hybrid symbol: a colour, or generic for the 2 of {2/W}. */
const HYBRID_SIDE: Readonly<Record<string, string>> = {
  W: "var(--color-mana-w)",
  U: "var(--color-mana-u)",
  B: "var(--color-mana-b)",
  R: "var(--color-mana-r)",
  G: "var(--color-mana-g)",
  C: "var(--color-mana-c)",
  "2": "var(--color-mana-generic)",
};

/**
 * One symbol: {T} as the tap arrow, a hybrid symbol ({R/W}, {2/W}) as a circle split into its two colours, a
 * Phyrexian one ({R/P}) in its colour with Φ, everything else as letter or number in its colour.
 */
function ManaSymbol({ symbol, label = `{${symbol}}` }: { symbol: string; label?: string }) {
  if (symbol === "T" || symbol === "Q") {
    return (
      <span
        className={symbol === "Q" ? "mana-symbol mana-symbol--tap mana-symbol--untap" : "mana-symbol mana-symbol--tap"}
        aria-label={label}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 13V6.5a3 3 0 0 1 3-3h4" />
          <path d="M9 1l3 2.5L9 6" />
        </svg>
      </span>
    );
  }
  const [a, b] = symbol.split("/");
  if (a !== undefined && b !== undefined) {
    const left = HYBRID_SIDE[a];
    const right = b === "P" ? left : HYBRID_SIDE[b];
    if (left !== undefined && right !== undefined) {
      // Custom properties are not in React's CSSProperties type.
      const style = { "--mana-a": left, "--mana-b": right } as CSSProperties;
      return (
        <span className="mana-symbol mana-symbol--hybrid" style={style} aria-label={label}>
          {b === "P" ? "\u03a6" : a === "2" ? "2" : ""}
        </span>
      );
    }
  }
  return (
    <span className={`mana-symbol mana-symbol--${manaSymbolClass(symbol)}`} aria-label={label}>
      {symbol}
    </span>
  );
}
