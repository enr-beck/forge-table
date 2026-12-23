import type { CSSProperties } from "react";
import type { DrawnCardBack } from "../game/cardBacks.ts";
import { useCardBackOf } from "./CardBacks.tsx";
import { SHAPES } from "./manaShapes.ts";

/**
 * Our own card back, as the card's owner chose it (phase 045; colours, symbols and frames: phase 063). `back` draws
 * one regardless of the table, for the pictures in the settings.
 */
export function CardBack({ ownerId, back }: { ownerId?: number | null; back?: DrawnCardBack }) {
  const backOf = useCardBackOf();
  const { design, tint, edge, symbol, frame } = back ?? backOf(ownerId);
  const style = {
    ...(tint && { "--tint": `var(--color-tint-${tint})` }),
    ...(edge && { "--edge": `var(--color-tint-${edge})` }),
  } as CSSProperties;
  const classes = [
    "card-back",
    tint && "card-back--tinted",
    edge && "card-back--edged",
    symbol !== "own" && "card-back--symbol",
    frame !== "own" && `card-back--${frame}`,
  ];
  return (
    <div className={classes.filter(Boolean).join(" ")} style={style} aria-hidden="true">
      <div className={`card__back card__back--${design}`} />
      {frame === "rich" && <Corners />}
      {symbol !== "own" && <Medal symbol={symbol} />}
    </div>
  );
}

const MANA = { w: SHAPES.W, u: SHAPES.U, b: SHAPES.B, r: SHAPES.R, g: SHAPES.G };

const ORNAMENTS = {
  snow: (
    <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
      {[0, 60, 120, 180, 240, 300].map((turn) => (
        <path
          key={turn}
          transform={`rotate(${turn} 50 50)`}
          d="M50 50V8M50 22L38 12M50 22L62 12M50 35L40 27M50 35L60 27"
        />
      ))}
    </g>
  ),
  // A Christmas tree: a star on top, holes for the baubles (the fir of the green mana sign has neither)
  tree: (
    <path
      fillRule="evenodd"
      d="M50 0l4 9 10 1-7.500 6.500 2 9.500-8.500-5-8.500 5 2-9.500L36 10l10-1zM50 27l17 21h-8l17 21h-9l15 17H56v10H44V86H18l15-17h-9l17-21h-8zM47 44a4 4 0 1 0 .01 0zM57 58a4 4 0 1 0 .01 0zM40 64a4 4 0 1 0 .01 0zM62 74a4 4 0 1 0 .01 0zM49 74a4 4 0 1 0 .01 0z"
    />
  ),
  gift: (
    <path
      fillRule="evenodd"
      d="M12 34h33v14H12zM55 34h33v14H55zM16 54h29v36H16zM55 54h29v36H55zM50 30C40 4 14 8 20 22c3 8 18 8 30 8zM50 30C60 4 86 8 80 22c-3 8-18 8-30 8z"
    />
  ),
  star: <path d="M50 14l9 25 27-1-21 17 8 26-23-15-23 15 8-26-21-17 27 1z" />,
  leaf: (
    <path
      d="M50 84V46M50 60C30 62 20 48 20 30C40 30 50 42 50 60zM50 52C70 54 80 40 80 22C60 22 50 34 50 52z"
      stroke="currentColor"
      strokeWidth="4"
    />
  ),
  rose: <path fillRule="evenodd" d="M50 12l8 30 30 8-30 8-8 30-8-30-30-8 30-8zM50 43a7 7 0 1 0 .01 0z" />,
  knot: (
    <path
      d="M50 20C80 20 80 50 50 50S20 80 50 80S80 50 50 50S20 20 50 20zM20 50C20 20 50 20 50 50S80 80 80 50S50 20 50 50S20 80 20 50z"
      fill="none"
      stroke="currentColor"
      strokeWidth="7"
    />
  ),
};

/** The symbol in gold on a dark disc, so it reads the same on every colour. */
function Medal({ symbol }: { symbol: Exclude<DrawnCardBack["symbol"], "own"> }) {
  return (
    <svg className="card-back__medal" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="48" fill="var(--color-back-medal)" stroke="currentColor" strokeWidth="4" />
      <g transform="translate(17 17) scale(0.66)" fill="currentColor">
        {typeof symbol === "object" ? (
          <text x="50" y="80" textAnchor="middle" fontSize="88" fontWeight="700">
            {symbol.letter}
          </text>
        ) : symbol in MANA ? (
          <path fillRule="evenodd" d={MANA[symbol as keyof typeof MANA]} />
        ) : (
          ORNAMENTS[symbol as keyof typeof ORNAMENTS]
        )}
      </g>
    </svg>
  );
}

const CORNERS = ["", "translate(100 0) scale(-1 1)", "translate(0 140) scale(1 -1)", "translate(100 140) scale(-1 -1)"];

/** Frame "Ornate": a tendril in each corner, joined by thin lines. */
function Corners() {
  return (
    <svg
      className="card-back__corners"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      {CORNERS.map((transform) => (
        <g key={transform} transform={transform}>
          <path d="M8 36V16C8 10 10 8 16 8H36M8 36c8 0 10-8 5-10M36 8c0 8-8 10-10 5M13 13c8 0 14 6 14 14c-6 0-14-6-14-14z" />
          <circle cx="13" cy="13" r="2" fill="currentColor" />
        </g>
      ))}
      <path d="M42 8H58M42 132H58M8 42V98M92 42V98" />
    </svg>
  );
}
