import type { ReactNode } from "react";
import { H, W } from "./paint.ts";
import { round } from "./shapes.ts";
import type { Sign } from "./signs.ts";

/** The frame of a background with mana signs; cut off evenly on all sides, so that the signs stay in the middle. */
export function SignPicture({ children }: { children: ReactNode }) {
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
      {children}
    </svg>
  );
}

/** Every colour's sign is drawn once and then used at each of its places. */
export function PlacedSigns({
  id,
  signs,
  draw,
}: {
  id: string;
  signs: readonly Sign[];
  draw: (sign: Sign) => ReactNode;
}) {
  const first = signs.filter((s, i) => signs.findIndex((o) => o.color === s.color) === i);
  return (
    <>
      <defs>
        {first.map((s) => (
          <g key={s.color} id={`${id}sign${s.color}`}>
            {draw(s)}
          </g>
        ))}
      </defs>
      {signs.map((s) => (
        <use
          key={`${s.x} ${s.y}`}
          data-sign={s.color}
          href={`#${id}sign${s.color}`}
          transform={`translate(${round(s.x)} ${s.y}) rotate(${s.turn})`}
        />
      ))}
    </>
  );
}
