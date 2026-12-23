/** Line drawings for the tiles of the start page (phase 055) and the room's heading; decoration, the heading says what the tile is. */
export function TileIcon({ kind }: { kind: keyof typeof TILE_ICONS }) {
  return (
    <span className="start__tile-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22">
        {TILE_ICONS[kind]}
      </svg>
    </span>
  );
}

const TILE_ICONS = {
  friends: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M2.5 20c.5-4 3.3-6 6.5-6s6 2 6.5 6M15.5 14.5c3 0 5.3 1.7 6 5" />
    </>
  ),
  ai: (
    <>
      <rect x="5" y="7" width="14" height="11" rx="2" />
      <path d="M12 7V4M2 12v3M22 12v3" />
      <circle cx="12" cy="3" r="1" />
      <circle cx="9.5" cy="12" r="1.2" />
      <circle cx="14.5" cy="12" r="1.2" />
    </>
  ),
  draft: (
    <>
      <rect x="4" y="6" width="10" height="14" rx="1.5" />
      <path d="M8 4h9.5A1.5 1.5 0 0 1 19 5.5V17M7 11h4M7 14h4" />
    </>
  ),
  puzzle: (
    <path d="M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3z" />
  ),
  tutorial: (
    <>
      <path d="M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14" />
    </>
  ),
  replay: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />
    </>
  ),
} as const;
