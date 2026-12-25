/**
 * Small wrappers around browser storage that never throw (storage can be blocked or full).
 * "local" survives restarts (name, last deck); "session" is per tab (the seat's session token,
 * so two tabs can be two players for local testing).
 */
export type StorageKind = "local" | "session";

function area(kind: StorageKind): Storage | null {
  try {
    return kind === "local" ? localStorage : sessionStorage;
  } catch {
    return null; // storage blocked
  }
}

export function readStored(kind: StorageKind, key: string): string | null {
  try {
    return area(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

type WriteListener = (key: string) => void;
let onLocalWrite: WriteListener | null = null;

/** Tells one listener about every changed "local" entry (the profile kept on the gateway, phase 065). */
export function listenToLocalWrites(listener: WriteListener | null): void {
  onLocalWrite = listener;
}

export function writeStored(kind: StorageKind, key: string, value: string | null): void {
  try {
    const s = area(kind);
    if (value === null) s?.removeItem(key);
    else s?.setItem(key, value);
  } catch {
    // storage blocked or full: nothing to remember
  }
  if (kind === "local") onLocalWrite?.(key);
}

/** Session token of the seat this tab sits on. */
export const TOKEN_KEY = "forge-table.sessionToken";

/** Session token of the draft seat this tab sits on (phase 010); kept while a drafted match is played. */
export const DRAFT_TOKEN_KEY = "forge-table.draftToken";
/** The room this tab watches (phase 051), as JSON {code, name}: watched again after a reload or reconnect. */
export const WATCH_KEY = "forge-table.watching";

/** A setting that is on or off, as "on" / "off"; `fallback` when it is missing or neither. */
export function storedFlag(key: string, fallback: boolean): boolean {
  const stored = readStored("local", key);
  return stored === "on" || (stored !== "off" && fallback);
}

export function storeFlag(key: string, on: boolean): void {
  writeStored("local", key, on ? "on" : "off");
}

/** A setting with a few possible values; `fallback` when it is missing or none of them. */
export function storedChoice<const T extends string, F>(key: string, choices: readonly T[], fallback: F): T | F {
  const stored = readStored("local", key);
  return choices.find((c) => c === stored) ?? fallback;
}

/** A setting that is a number from min to max; `fallback` when it is missing or unusable. */
export function storedNumber(key: string, min: number, max: number, fallback: number): number {
  const raw = readStored("local", key);
  const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return value >= min && value <= max ? value : fallback;
}
