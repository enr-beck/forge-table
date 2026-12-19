import type { ManaColor } from "@forge-table/protocol";
import { SHAPES } from "./manaShapes.ts";

/** A large, pale sign for one mana colour; center = its middle in percent of the half. */
export function ManaShape({ color, center }: { color: ManaColor; center: number }) {
  return (
    <svg
      className={`mana-shape scene--${color.toLowerCase()}`}
      style={{ left: `${center}%` }}
      viewBox="0 0 100 100"
      data-color={color}
    >
      <path fillRule="evenodd" d={SHAPES[color]} />
    </svg>
  );
}
