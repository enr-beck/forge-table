import { useId } from "react";
import { patternTile } from "../game/backgrounds.ts";
import { SHAPES } from "./manaShapes.ts";

/** Size of one sign in px. */
const SIZE = 44;

/** Small mana signs in staggered rows over the whole half, the deck's colours mixed. */
export function ManaPattern({ colors }: { colors: string }) {
  const id = useId();
  const tile = patternTile(colors);
  return (
    <svg className="mana-pattern">
      <defs>
        <pattern id={id} width={tile.width} height={tile.height} patternUnits="userSpaceOnUse">
          {tile.signs.map(({ color, x, y, turn }) => (
            <path
              key={`${x} ${y}`}
              className={`mana-pattern__sign scene--${color.toLowerCase()}`}
              data-color={color}
              fillRule="evenodd"
              d={SHAPES[color]}
              transform={`translate(${x} ${y}) rotate(${turn}) scale(${SIZE / 100}) translate(-50 -50)`}
            />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
