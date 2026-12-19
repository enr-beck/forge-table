import type { ReactNode } from "react";
import type { Phase } from "@forge-table/protocol";

/** Phases of one kind share a colour (phase-icon--<kind> in app.css). */
type PhaseKind = "upkeep" | "draw" | "main" | "combat" | "end";

const line = (d: string, width = 2.2) => <path d={d} fill="none" strokeWidth={width} />;

/* The turn as a day: sunrise, card, sun, the combat steps, moon */
const SUNRISE = (
  <>
    <path d="M6.5 17a5.5 5.5 0 0 1 11 0z" />
    {line("M2 21h20M12 5v3M3.8 9.2l2 1.8M20.2 9.2l-2 1.8")}
  </>
);
const CARD = (
  <path
    fillRule="evenodd"
    d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm4 4.5v6H7.8l4.2 5 4.2-5H13v-6z"
  />
);
const SUN = (
  <>
    <circle cx="12" cy="12" r="5" />
    {line("M20 12h2.6M1.4 12H4M12 1.4V4M12 20v2.6M17.7 6.3l1.8-1.8M4.5 19.5l1.8-1.8M17.7 17.7l1.8 1.8M4.5 4.5l1.8 1.8")}
  </>
);
const MOON = <path d="M20.5 14.8A9 9 0 1 1 9.2 3.5a7.2 7.2 0 0 0 11.3 11.3z" />;
const CROSSED_SWORDS = (
  <>
    {line("M4 3.5l12.5 12.5M20 3.5L7.5 16", 2.8)}
    {line("M13.5 19l5.5-5.5M10.5 19L5 13.5M17 17l3.5 3.5M7 17l-3.5 3.5")}
  </>
);
const SWORD = (
  <>
    <path d="M22 2l-1 5.5L11.5 17 7 12.5 16.5 3z" />
    {line("M4.5 11.5l8 8M7.5 16.5L3 21", 2.6)}
  </>
);
const SHIELD = <path d="M12 1.5l9 3v7c0 5.5-3.8 9.2-9 11-5.2-1.8-9-5.5-9-11v-7z" />;
const BOLT = <path d="M14.5 1.5L4 14h6.5L8.5 22.5 20 9.5h-7z" />;
const BURST = (
  <path d="M12 1l2.5 6 5.3-2.8L17 9.5l6 2.5-6 2.5 2.8 5.3-5.3-2.8L12 23l-2.5-6-5.3 2.8L7 14.5 1 12l6-2.5-2.8-5.3L9.5 7z" />
);
const FLAG = (
  <>
    {line("M5 2.5v19", 2.4)}
    <path d="M6 3.5h14l-3.5 5 3.5 5H6z" />
  </>
);

const ICONS: Record<Phase, readonly [PhaseKind, ReactNode]> = {
  UNTAP: ["upkeep", SUNRISE],
  UPKEEP: ["upkeep", SUNRISE],
  DRAW: ["draw", CARD],
  MAIN1: ["main", SUN],
  COMBAT_BEGIN: ["combat", CROSSED_SWORDS],
  COMBAT_DECLARE_ATTACKERS: ["combat", SWORD],
  COMBAT_DECLARE_BLOCKERS: ["combat", SHIELD],
  COMBAT_FIRST_STRIKE_DAMAGE: ["combat", BOLT],
  COMBAT_DAMAGE: ["combat", BURST],
  COMBAT_END: ["combat", FLAG],
  MAIN2: ["main", SUN],
  END_OF_TURN: ["end", MOON],
  CLEANUP: ["end", MOON],
};

/** Symbol of a phase: in the colour of its kind when on, grey when off. Decorative, the button carries the name. */
export function PhaseIcon({ phase, on }: { phase: Phase; on: boolean }) {
  const [kind, art] = ICONS[phase];
  return (
    <svg className={`phase-icon ${on ? `phase-icon--${kind}` : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      {art}
    </svg>
  );
}
