/**
 * Group and display name of a test scenario, from its file name only: the boards to play by hand are named
 * `try-<group>-<topic>` (docs/development.md), e.g. "try-combat-ninjutsu-fight" → group "combat", title
 * "Ninjutsu fight". A name without that pattern (the gateway tests' boards, an older "try-saga") has no group and
 * shows as its topic.
 */
export interface ScenarioName {
  /** First part after "try-", lower case; null = no group. */
  readonly group: string | null;
  /** The rest, words separated by spaces, the first one capitalised. */
  readonly title: string;
}

/** The groups the docs name, in the order the list shows them; others follow alphabetically, ungrouped ones last. */
export const SCENARIO_GROUPS = ["cast", "combat", "permanent", "zone", "rules", "table", "mode"] as const;

export function scenarioName(name: string): ScenarioName {
  const rest = name.startsWith("try-") ? name.slice("try-".length) : name;
  const dash = name.startsWith("try-") ? rest.indexOf("-") : -1;
  if (dash <= 0 || dash === rest.length - 1) return { group: null, title: words(rest) };
  return { group: rest.slice(0, dash), title: words(rest.slice(dash + 1)) };
}

/** Compares two groups: the known ones by their place, then others alphabetically, null (no group) last. */
export function compareGroups(a: string | null, b: string | null): number {
  const known: readonly string[] = SCENARIO_GROUPS;
  const rank = (g: string | null) => (g === null ? 1000 : known.includes(g) ? known.indexOf(g) : 100);
  const byRank = rank(a) - rank(b);
  if (byRank !== 0 || a === null || b === null) return byRank;
  return a < b ? -1 : a > b ? 1 : 0;
}

function words(text: string): string {
  const spaced = text.replace(/[-_]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
