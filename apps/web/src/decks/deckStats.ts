import { useMemo, useSyncExternalStore } from "react";
import { readStored, writeStored } from "../net/storage.ts";
import { preconKey, sampleKey, savedKey, type FavouriteKey } from "./favourites.ts";
import { fingerprint } from "./deckLegality.ts";
import type { SavedDeck } from "./deckStore.ts";
import { sampleDecks } from "./sampleDecks.ts";
import { currentDeckKey } from "./sampleDeckRenames.ts";

/**
 * Wins and losses per deck (phase 071), kept as the list of games played rather than as counters: two devices with
 * the same personal code (phase 065) then add up their games instead of one count replacing the other. Who won is
 * Forge's verdict; it is only remembered here.
 */
export const DECK_STATS_KEY = "forge-table.deckStats";
/** Which of Forge's precons a deck text was (JSON {fingerprint: precon id}); after a reload the text alone is left. */
export const PRECON_TEXTS_KEY = "forge-table.preconTexts";

/** The oldest games go first; about 700 KB, well below a profile's limit (FT_PROFILE_MAX_BYTES). */
const MAX_GAMES = 5000;
const MAX_PRECON_TEXTS = 200;

export type GameResult = "won" | "lost" | "drawn";
/** "ai" = every opponent was the AI, "friends" = at least one person. */
export type OpponentKind = "ai" | "friends";

export interface PlayedGame {
  /** The same for a game that is reported again after a reload, so it counts once. */
  readonly id: string;
  /** The deck, named like a favourite: `saved:<id>`, `sample:<id>` or `precon:<id>`. */
  readonly deck: string;
  readonly against: OpponentKind;
  readonly result: GameResult;
  /** Milliseconds since 1970. */
  readonly at: number;
}

export interface Tally {
  readonly won: number;
  readonly lost: number;
  readonly drawn: number;
}

export interface DeckRecord {
  readonly friends: Tally;
  readonly ai: Tally;
  /** When the deck was last played, in milliseconds since 1970. */
  readonly last: number;
}

export const NO_GAMES: Tally = { won: 0, lost: 0, drawn: 0 };

function isPlayedGame(value: unknown): value is PlayedGame {
  if (typeof value !== "object" || value === null) return false;
  const g = value as Record<string, unknown>;
  return (
    typeof g["id"] === "string" &&
    typeof g["deck"] === "string" &&
    (g["against"] === "ai" || g["against"] === "friends") &&
    (g["result"] === "won" || g["result"] === "lost" || g["result"] === "drawn") &&
    typeof g["at"] === "number"
  );
}

/** All games kept, a renamed sample deck under its new id; a broken entry is skipped, broken storage gives an empty list. */
export function loadGames(): readonly PlayedGame[] {
  try {
    const parsed: unknown = JSON.parse(readStored("local", DECK_STATS_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(isPlayedGame).map((g) => ({ ...g, deck: currentDeckKey(g.deck) }))
      : [];
  } catch {
    return [];
  }
}

export function gamesOf(tally: Tally): number {
  return tally.won + tally.lost + tally.drawn;
}

/** Share of wins in percent, draws left out; null without a decided game. */
export function winRate(tally: Tally): number | null {
  const decided = tally.won + tally.lost;
  return decided === 0 ? null : Math.round((tally.won / decided) * 100);
}

export function addTallies(a: Tally, b: Tally): Tally {
  return { won: a.won + b.won, lost: a.lost + b.lost, drawn: a.drawn + b.drawn };
}

/** The games summed up per deck key. */
export function recordsOf(games: readonly PlayedGame[]): ReadonlyMap<string, DeckRecord> {
  const records = new Map<string, DeckRecord>();
  for (const { deck, against, result, at } of games) {
    const before = records.get(deck) ?? { friends: NO_GAMES, ai: NO_GAMES, last: 0 };
    const tally = { ...before[against], [result]: before[against][result] + 1 };
    records.set(deck, { ...before, [against]: tally, last: Math.max(before.last, at) });
  }
  return records;
}

/**
 * Which deck a text is: one of the player's, a sample deck or one of Forge's precons, as long as it is unchanged;
 * null for any other text.
 */
export function deckKeyOf(text: string, saved: readonly SavedDeck[]): FavouriteKey | null {
  const own = saved.find((d) => d.text === text);
  if (own) return savedKey(own.id);
  const sample = sampleDecks.find((d) => d.text === text);
  if (sample) return sampleKey(sample.id);
  const precon = loadPreconTexts()[fingerprint(text)];
  return precon === undefined ? null : preconKey(precon);
}

function loadPreconTexts(): Readonly<Record<string, string>> {
  try {
    const parsed: unknown = JSON.parse(readStored("local", PRECON_TEXTS_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}

/** Remembers which precons these texts are (preconTexts of the deck editor's state). */
export function rememberPreconTexts(texts: Readonly<Record<string, string | null>>): void {
  const known = loadPreconTexts();
  const added = Object.entries(texts).flatMap(([id, text]) => {
    if (text === null) return [];
    const print = fingerprint(text);
    return known[print] === id ? [] : [[print, id] as const];
  });
  if (added.length === 0) return;
  const all = [...Object.entries(known), ...added].slice(-MAX_PRECON_TEXTS);
  writeStored("local", PRECON_TEXTS_KEY, JSON.stringify(Object.fromEntries(all)));
}

// One copy for the whole page, as with the favourites.
let current: readonly PlayedGame[] | null = null;
const listeners = new Set<() => void>();

function snapshot(): readonly PlayedGame[] {
  current ??= loadGames();
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Always changes the stored list, not this tab's copy: another tab may have added a game. */
function store(change: (games: readonly PlayedGame[]) => readonly PlayedGame[]): void {
  current = change(loadGames());
  writeStored("local", DECK_STATS_KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

/** Adds a finished game; one with the same id is already counted. */
export function addGame(game: PlayedGame): void {
  if (loadGames().some((g) => g.id === game.id)) return;
  store((games) => [...games, game].slice(-MAX_GAMES));
}

/** Forgets the games of one deck. */
export function resetDeckStats(deck: string): void {
  if (loadGames().some((g) => g.deck === deck)) store((games) => games.filter((g) => g.deck !== deck));
}

/** The stored games were replaced (phase 065, or by a test): read them again. */
export function reloadDeckStats(): void {
  current = null;
  listeners.forEach((l) => l());
}

export function useDeckRecords(): ReadonlyMap<string, DeckRecord> {
  const games = useSyncExternalStore(subscribe, snapshot);
  return useMemo(() => recordsOf(games), [games]);
}
