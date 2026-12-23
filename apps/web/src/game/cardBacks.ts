import type { ManaColor } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Our own card back designs (phase 045), never the original card back. Each player chooses one for their own hidden
 * cards; the gateway shows the choice to everybody at the table, like sleeves. The ids go over the wire
 * (`setCardBack`, `SeatState.cardBack`), so keep them once released; an unknown id is drawn as the default.
 *
 * Since phase 063 a design can be recoloured and carry a symbol and a frame. All four travel in the one id the gateway
 * passes on unread: "stars" (as before) or "stars--red--leaf--gold". It allows 32 characters, so new parts stay short.
 */
export const CARD_BACKS = ["classic", "woodblock", "stars", "manuscript", "five-colors", "plain"] as const;
export type CardBackDesign = (typeof CARD_BACKS)[number];
export const DEFAULT_CARD_BACK: CardBackDesign = "classic";

/** localStorage key of the setting "Card back". */
export const CARD_BACK_KEY = "forge-table.cardBack";

/** "own" = the design's original colours, "deck" = matching the colours of the owner's deck. */
export const CARD_BACK_TINTS = [
  "own",
  "deck",
  "red",
  "gold",
  "green",
  "teal",
  "blue",
  "purple",
  "silver",
  "black",
] as const;
export type CardBackTint = (typeof CARD_BACK_TINTS)[number];

/** "own" = what the design has in the middle, then the mana signs, ornaments ("rose" = compass) and the initial. */
export const CARD_BACK_SYMBOLS = [
  "own",
  "w",
  "u",
  "b",
  "r",
  "g",
  "star",
  "leaf",
  "rose",
  "knot",
  "snow",
  "tree",
  "gift",
  "name",
] as const;
export type CardBackSymbol = (typeof CARD_BACK_SYMBOLS)[number];

export const CARD_BACK_FRAMES = ["own", "gold", "rich"] as const;
export type CardBackFrame = (typeof CARD_BACK_FRAMES)[number];

/** What a player chose. */
export interface CardBackLook {
  readonly design: CardBackDesign;
  readonly tint: CardBackTint;
  readonly symbol: CardBackSymbol;
  readonly frame: CardBackFrame;
}
export const DEFAULT_BACK_LOOK: CardBackLook = {
  design: DEFAULT_CARD_BACK,
  tint: "own",
  symbol: "own",
  frame: "own",
};

const SEPARATOR = "--"; // "five-colors" has a single one

/** The look for any id; null, unknown or incomplete ids give the default. */
export function parseCardBack(id: string | null | undefined): CardBackLook {
  const [d, t = "own", s = "own", f = "own", ...rest] = (id ?? "").split(SEPARATOR);
  const design = CARD_BACKS.find((x) => x === d);
  const tint = CARD_BACK_TINTS.find((x) => x === t);
  const symbol = CARD_BACK_SYMBOLS.find((x) => x === s);
  const frame = CARD_BACK_FRAMES.find((x) => x === f);
  return design && tint && symbol && frame && rest.length === 0 ? { design, tint, symbol, frame } : DEFAULT_BACK_LOOK;
}

/** The id of a look; an unchanged design keeps its plain id from phase 045. */
export function wireCardBack({ design, tint, symbol, frame }: CardBackLook): string {
  const plain = tint === "own" && symbol === "own" && frame === "own";
  return plain ? design : [design, tint, symbol, frame].join(SEPARATOR);
}

export function loadCardBack(): CardBackLook {
  return parseCardBack(readStored("local", CARD_BACK_KEY));
}

export function saveCardBack(look: CardBackLook): void {
  writeStored("local", CARD_BACK_KEY, wireCardBack(look));
}

/** The colours of the theme (`--color-tint-…`); "white" only comes from a deck. */
export type TintColor = Exclude<CardBackTint, "own" | "deck"> | "white";

/** A look as it is drawn, with the owner's deck colours and name filled in. */
export interface DrawnCardBack {
  readonly design: CardBackDesign;
  readonly tint: TintColor | null;
  /** The edge of a back that matches a deck of two colours. */
  readonly edge: TintColor | null;
  readonly symbol: Exclude<CardBackSymbol, "name"> | { readonly letter: string };
  readonly frame: CardBackFrame;
}

const DECK_TINTS: Record<Exclude<ManaColor, "C">, TintColor> = {
  W: "white",
  U: "blue",
  B: "black",
  R: "red",
  G: "green",
};

/**
 * `colors` are the owner's deck colours as the gateway sent them: for an opponent only those already shown, so the
 * back gives nothing away. One colour tints the back, a second one its edge, more are gold and none is silver.
 */
export function drawnCardBack(look: CardBackLook, owner: { colors: string; name: string | null }): DrawnCardBack {
  const { design, tint, symbol, frame } = look;
  const deck = Object.entries(DECK_TINTS).flatMap(([color, t]) => (owner.colors.includes(color) ? [t] : []));
  const [first = "silver", second = null] = deck.length > 2 ? (["gold"] as const) : deck;
  const letter = /[\p{L}\p{N}]/u.exec(owner.name ?? "")?.[0].toUpperCase();
  return {
    design,
    frame,
    tint: tint === "own" ? null : tint === "deck" ? first : tint,
    edge: tint === "deck" ? second : null,
    symbol: symbol !== "name" ? symbol : letter === undefined ? "star" : { letter },
  };
}
