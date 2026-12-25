import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../net/storage.ts";
import { currentDeckKey } from "./sampleDeckRenames.ts";

/**
 * Decks marked with a star (phase 045), kept apart from the decks themselves so that marking changes no `updatedAt`
 * and sample decks and Forge's precons can be marked too. A key names the kind of deck and its id:
 * `saved:<id>`, `sample:<id>` or `precon:<id>`.
 */
export const FAVOURITES_KEY = "forge-table.favourites";

export type FavouriteKey = `saved:${string}` | `sample:${string}` | `precon:${string}`;

export const savedKey = (id: string): FavouriteKey => `saved:${id}`;
export const sampleKey = (id: string): FavouriteKey => `sample:${id}`;
export const preconKey = (id: string): FavouriteKey => `precon:${id}`;

/** The stored keys, a renamed sample deck under its new id; broken storage gives none. */
export function loadFavourites(): ReadonlySet<string> {
  const raw = readStored("local", FAVOURITES_KEY);
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    return new Set(
      Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string").map(currentDeckKey) : [],
    );
  } catch {
    return new Set();
  }
}

/** Marks an unmarked deck and unmarks a marked one. */
export function toggled(favourites: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(favourites);
  if (!next.delete(key)) next.add(key);
  return next;
}

/** Favourites first, otherwise the order stays as it was. */
export function favouritesFirst<T>(items: readonly T[], isFavourite: (item: T) => boolean): T[] {
  return [...items.filter(isFavourite), ...items.filter((item) => !isFavourite(item))];
}

/** One of the items at random; undefined without any. Tests pass their own `random` (0 ≤ n < 1). */
export function randomItem<T>(items: readonly T[], random: () => number = Math.random): T | undefined {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

// One copy for the whole page, so that every list shows a star set in another one at once.
let current: ReadonlySet<string> | null = null;
const listeners = new Set<() => void>();

function snapshot(): ReadonlySet<string> {
  current ??= loadFavourites();
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function store(next: ReadonlySet<string>): void {
  current = next;
  writeStored("local", FAVOURITES_KEY, JSON.stringify([...next]));
  listeners.forEach((l) => l());
}

/** The stored favourites were replaced (phase 065): every list reads them again. */
export function reloadFavourites(): void {
  current = null;
  listeners.forEach((l) => l());
}

/** Forgets the copy in memory; for tests that change the storage themselves. */
export function resetFavouritesForTests(): void {
  current = null;
}

export interface Favourites {
  readonly has: (key: string) => boolean;
  readonly toggle: (key: string) => void;
  readonly remove: (key: string) => void;
  readonly keys: ReadonlySet<string>;
}

export function useFavourites(): Favourites {
  const keys = useSyncExternalStore(subscribe, snapshot);
  return {
    keys,
    has: (key) => keys.has(key),
    toggle: (key) => store(toggled(snapshot(), key)),
    remove: (key) => {
      if (snapshot().has(key)) store(toggled(snapshot(), key));
    },
  };
}
