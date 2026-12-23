import type { Precon, PreconKind } from "@forge-table/protocol";

/** Order of the groups in the list of preconstructed decks (phase 084). */
const KIND_ORDER: readonly PreconKind[] = [
  "commander",
  "duel",
  "tournament",
  "challenger",
  "theme",
  "intro",
  "starter",
  "other",
];

export interface PreconGroup {
  /** `kind:<kind>` or `year:<year>` ("year:" without a known year). */
  readonly key: string;
  readonly kind: PreconKind;
  /** Set when the list is grouped by year instead of by kind; null = no year known. */
  readonly year?: number | null;
  readonly decks: readonly Precon[];
}

/**
 * The matching decks in groups, the newest first in each (`matches` keeps its order within a year). `all` is the list
 * before searching: when it has only one kind (the Commander decks in a Commander room), the groups are the years.
 */
export function groupPrecons(all: readonly Precon[], matches: readonly Precon[]): PreconGroup[] {
  const byYear = new Set(all.map((p) => p.kind)).size <= 1;
  const newestFirst = [...matches].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  const groups = new Map<string, { key: string; kind: PreconKind; year?: number | null; decks: Precon[] }>();
  for (const p of newestFirst) {
    const key = byYear ? `year:${p.year ?? ""}` : `kind:${p.kind}`;
    const group = groups.get(key) ?? { key, kind: p.kind, ...(byYear && { year: p.year }), decks: [] };
    group.decks.push(p);
    groups.set(key, group);
  }
  const list = [...groups.values()];
  return byYear ? list : list.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}
