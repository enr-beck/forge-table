import { createContext, useContext, type ReactNode } from "react";
import type { KeywordState } from "@forge-table/protocol";
import { DEFAULT_KEYWORD_ICON_LAYOUTS, type KeywordIconStyle } from "../game/keywordIcons.ts";

/*
 * Keyword ability icons on a card, in the layout chosen in the settings. Our own simple shapes in a 24 x 24 square,
 * not the icons of other Magic clients (CLAUDE.md, section 10). Which keyword a card has comes from Forge's list
 * (CardState.keywords); this only picks a picture for a title.
 */

const line = (d: string, width = 2.2) => (
  <path d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" />
);

const SWORD = (
  <>
    <path d="M19.5 2.5l2 0-.2 2.2-9.6 9.6-2-2z" />
    {line("M6 12.5l5.5 5.5M8.5 15.5L3.5 20.5", 2.4)}
  </>
);

const ICONS: Record<string, ReactNode> = {
  // A wing
  flying: (
    <path d="M2 18C4 9 10 4 22 3c-1.5 2-3 3-5 3.6 1.4.2 2.7 0 3.8-.4-1.2 2-3 3.3-5.3 3.8 1.2.4 2.4.4 3.6.1-1.6 2-3.8 3.1-6.4 3.3.9.6 2 .9 3.1.9C13 16.5 8 18 2 18z" />
  ),
  // One sword
  "first strike": SWORD,
  // Two crossed swords
  "double strike": (
    <>
      {line("M4 3.5l12.5 12.5M20 3.5L7.5 16", 2.8)}
      {line("M13.5 19l5.5-5.5M10.5 19L5 13.5M17 17l3.5 3.5M7 17l-3.5 3.5")}
    </>
  ),
  // An arrow breaking through a wall
  trample: (
    <>
      <path d="M2 10.5h11V6.5l7 5.5-7 5.5v-4H2z" />
      {line("M16.5 3v5M16.5 16v5M20 2.5l-2 3M20 21.5l-2-3", 1.8)}
    </>
  ),
  // An open eye
  vigilance: (
    <>
      <path
        fillRule="evenodd"
        d="M1 12c3-5 7-7.5 11-7.5S20 7 23 12c-3 5-7 7.5-11 7.5S4 17 1 12zm11-4.5a4.5 4.5 0 1 0 .01 0zm0 2.5a2 2 0 1 1-.01 0z"
      />
    </>
  ),
  // A skull
  deathtouch: (
    <path
      fillRule="evenodd"
      d="M12 2C6.5 2 3 5.6 3 10.3c0 3 1.4 4.8 3.6 5.9V20c0 1.1.9 2 2 2h1.6v-2.6h1.6V22h.4v-2.6h1.6V22H15.4c1.1 0 2-.9 2-2v-3.8c2.2-1.1 3.6-2.9 3.6-5.9C21 5.6 17.5 2 12 2zM8.3 9.3a2.2 2.4 0 1 0 .01 0zm7.4 0a2.2 2.4 0 1 0 .01 0zM12 13.5l1.4 2.5h-2.8z"
    />
  ),
  // A heart with a drop
  lifelink: (
    <path
      fillRule="evenodd"
      d="M12 21.5C6 17 2 13.5 2 8.8 2 5.6 4.4 3.3 7.3 3.3c2 0 3.6 1 4.7 2.6 1.1-1.6 2.7-2.6 4.7-2.6 2.9 0 5.3 2.3 5.3 5.5 0 4.7-4 8.2-10 12.7zM12 8.5c-1.3 2-2.3 3.3-2.3 4.6a2.3 2.3 0 0 0 4.6 0c0-1.3-1-2.6-2.3-4.6z"
    />
  ),
  // A spider web
  reach: (
    <>
      {line("M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1", 1.4)}
      {line("M12 6.5l3.9 1.6 1.6 3.9-1.6 3.9-3.9 1.6-3.9-1.6L6.5 12l1.6-3.9z", 1.4)}
      {line("M12 10l1.4.6.6 1.4-.6 1.4-1.4.6-1.4-.6L10 12l.6-1.4z", 1.4)}
    </>
  ),
  // A shield
  hexproof: <path d="M12 1.5l9 3.5v6c0 5.5-3.7 9.8-9 11.5C6.7 20.8 3 16.5 3 11V5z" />,
  // A shield with a cut-out ring (Ward shows its cost beside it)
  ward: (
    <path
      fillRule="evenodd"
      d="M12 1.5l9 3.5v6c0 5.5-3.7 9.8-9 11.5C6.7 20.8 3 16.5 3 11V5zm0 5.5a4.5 4.5 0 1 0 .01 0zm0 2a2.5 2.5 0 1 1-.01 0z"
    />
  ),
  // A shield with a bar across: protection from something
  protection: (
    <path fillRule="evenodd" d="M12 1.5l9 3.5v6c0 5.5-3.7 9.8-9 11.5C6.7 20.8 3 16.5 3 11V5zM7 10v2.5h10V10z" />
  ),
  // A lightning bolt
  haste: <path d="M14 1L4 13.5h6.5L8.5 23 20 9.5h-6.8z" />,
  // Fangs
  menace: <path d="M2 4h20c0 3-1 5-3 6.2L17 20l-2.4-8.6c-.8.2-1.7.3-2.6.3s-1.8-.1-2.6-.3L7 20 5 10.2C3 9 2 7 2 4z" />,
  // An anvil
  indestructible: (
    <path d="M2 5h15c2.5 0 4.5 1.3 5 3.5-2 0-4 .7-5 2.3-.6 1-1.4 1.7-2.5 2.2V16h2.5v3H7v-3h2.5v-3C6 12 3.4 9.5 2 5z" />
  ),
  // A wall of bricks
  defender: (
    <path
      fillRule="evenodd"
      d="M2 4h20v16H2zm2 2v3h7V6zm9 0v3h7V6zM4 11v3h3v-3zm5 0v3h7v-3zm9 0v3h2v-3zM4 16v2h7v-2zm9 0v2h7v-2z"
    />
  ),
  // A flash of light: a four-pointed star
  flash: <path d="M12 1l2.5 8.5L23 12l-8.5 2.5L12 23l-2.5-8.5L1 12l8.5-2.5z" />,
};

/** The icon for a keyword title from Forge, or null: "Ward {2}" → ward, "Protection from red" → protection. */
export function keywordIcon(title: string): { key: string; amount: string | null } | null {
  const lower = title.toLowerCase();
  const key = Object.keys(ICONS).find((k) => lower === k || lower.startsWith(`${k} `) || lower.startsWith(`${k}:`));
  if (key === undefined) return null;
  const amount = key === "ward" ? (/\{(\d+)\}/.exec(title)?.[1] ?? null) : null;
  return { key, amount };
}

/** The setting "Keyword icons on cards" (default medallions), provided once in App. */
export const KeywordIconsSetting = createContext<KeywordIconStyle>("medallions");

/** Direction and starting corner of each style, provided once in App. */
export const KeywordIconLayoutsSetting = createContext(DEFAULT_KEYWORD_ICON_LAYOUTS);

/** At most this many icons; beyond that the last one becomes "+N" (the rest are in the large preview). */
const MAX_ICONS = 3;

export function KeywordIcons({ keywords }: { keywords: readonly KeywordState[] }) {
  const style = useContext(KeywordIconsSetting);
  const layouts = useContext(KeywordIconLayoutsSetting);
  if (style === "off") return null;
  const { direction, x, y } = layouts[style];
  const found: { key: string; amount: string | null; title: string }[] = [];
  for (const k of keywords) {
    const icon = keywordIcon(k.title);
    if (icon !== null && !found.some((f) => f.key === icon.key)) found.push({ ...icon, title: k.title });
  }
  if (found.length === 0) return null;
  const shown = found.length > MAX_ICONS ? found.slice(0, MAX_ICONS - 1) : found;
  const more = found.length - shown.length;
  return (
    <div
      className={`card__keywords card__keywords--${style} card__keywords--${direction} card__keywords--${x} card__keywords--${y}`}
    >
      {shown.map((f) => (
        <Medallion key={f.key} icon={f} title={f.title} />
      ))}
      {more > 0 && (
        <span
          className="card__keyword card__keyword--more"
          title={found
            .slice(shown.length)
            .map((f) => f.title)
            .join(", ")}
        >
          +{more}
        </span>
      )}
    </div>
  );
}

function Medallion({
  icon,
  title,
  className = "",
}: {
  icon: { key: string; amount: string | null };
  title: string;
  className?: string;
}) {
  return (
    <span className={`card__keyword ${className}`} title={title} aria-label={title} role="img">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        {ICONS[icon.key]}
      </svg>
      {icon.amount !== null && <span className="card__keyword-amount">{icon.amount}</span>}
    </span>
  );
}

/** The icon before a keyword's explanation in the large preview and the right-click overlay; none when switched off. */
export function KeywordListIcon({ title }: { title: string }) {
  const style = useContext(KeywordIconsSetting);
  const icon = keywordIcon(title);
  if (style === "off" || icon === null) return null;
  // Without Ward's cost: the title beside it names it.
  return <Medallion icon={{ ...icon, amount: null }} title={title} className="card__keyword--list" />;
}
