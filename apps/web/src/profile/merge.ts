import { DECK_GROUPING_KEY } from "../decks/deckGrouping.ts";
import { CUBES_KEY } from "../decks/cubeStore.ts";
import { DECK_CARD_SIZE_KEY } from "../decks/deckEditorView.ts";
import { DECK_STATS_KEY } from "../decks/deckStats.ts";
import { DECKS_KEY } from "../decks/deckStore.ts";
import { FAVOURITES_KEY } from "../decks/favourites.ts";
import { GAME_LOG_KEY } from "../game/gameLog.ts";
import { PHASE_STOPS_KEY } from "../game/phaseStops.ts";
import { SETTING_KEYS } from "../game/settingsTransfer.ts";
import { START_KEYS } from "../game/startChoices.ts";
import { SOLVED_KEY } from "../puzzles/puzzles.ts";

/** Stored entries by localStorage key; an entry that is not there has its default. */
export type ProfileData = Readonly<Record<string, string>>;

/** Entries that are JSON lists: two browsers' changes are put together item by item, not one list for the other. */
const LIST_KEYS: ReadonlySet<string> = new Set([DECKS_KEY, CUBES_KEY, FAVOURITES_KEY, SOLVED_KEY, DECK_STATS_KEY]);

/** Everything that belongs to the player rather than to this browser tab (no session tokens). */
export const PROFILE_KEYS: readonly string[] = [
  ...SETTING_KEYS,
  ...START_KEYS,
  DECKS_KEY,
  CUBES_KEY,
  FAVOURITES_KEY,
  SOLVED_KEY,
  DECK_STATS_KEY,
  PHASE_STOPS_KEY,
  GAME_LOG_KEY,
  DECK_GROUPING_KEY,
  DECK_CARD_SIZE_KEY,
];

/**
 * Puts together what this browser (`local`) and the gateway (`remote`) have, given what both had last time (`base`):
 * whoever changed an entry wins; if both did, this browser. Entries this version does not know stay as they are.
 */
export function mergeProfiles(base: ProfileData, local: ProfileData, remote: ProfileData): ProfileData {
  const merged = new Map(Object.entries(remote));
  for (const key of PROFILE_KEYS) {
    const value = mergeEntry(key, base[key], local[key], remote[key]);
    if (value === undefined) merged.delete(key);
    else merged.set(key, value);
  }
  return Object.fromEntries(merged);
}

/** The base for a browser that joins a profile: the profile's settings win, decks and favourites are added up. */
export function joiningBase(local: ProfileData): ProfileData {
  return Object.fromEntries(Object.entries(local).filter(([key]) => !LIST_KEYS.has(key)));
}

export function sameProfile(a: ProfileData, b: ProfileData): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

function mergeEntry(key: string, base?: string, local?: string, remote?: string): string | undefined {
  if (local === base) return remote;
  if (remote === base || local === remote) return local;
  if (!LIST_KEYS.has(key)) return local;
  return mergeLists(items(base), items(local), items(remote));
}

function mergeLists(
  base: ReadonlyMap<string, unknown>,
  local: ReadonlyMap<string, unknown>,
  remote: ReadonlyMap<string, unknown>,
): string {
  const result: unknown[] = [];
  for (const id of new Set([...local.keys(), ...remote.keys()])) {
    const [b, l, r] = [base.get(id), local.get(id), remote.get(id)];
    const text = JSON.stringify(b);
    const item = JSON.stringify(l) === text ? r : JSON.stringify(r) === text ? l : newer(l, r);
    if (item !== undefined) result.push(item);
  }
  return JSON.stringify(result);
}

/** Both changed the same deck: the later change; a change counts more than a deletion. */
function newer(local: unknown, remote: unknown): unknown {
  if (local === undefined || remote === undefined) return local ?? remote;
  return updatedAt(remote) > updatedAt(local) ? remote : local;
}

function updatedAt(item: unknown): number {
  return typeof item === "object" && item !== null && "updatedAt" in item && typeof item.updatedAt === "number"
    ? item.updatedAt
    : 0;
}

/** The list's items by id: a deck's or played game's own id, or the text itself (favourites, solved puzzles). */
function items(raw: string | undefined): ReadonlyMap<string, unknown> {
  const found = new Map<string, unknown>();
  let list: unknown;
  try {
    list = JSON.parse(raw ?? "[]");
  } catch {
    return found;
  }
  for (const item of Array.isArray(list) ? (list as unknown[]) : []) {
    if (typeof item === "string") found.set(item, item);
    else if (typeof item === "object" && item !== null && "id" in item && typeof item.id === "string")
      found.set(item.id, item);
  }
  return found;
}
