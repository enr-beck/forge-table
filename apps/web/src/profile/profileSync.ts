import { listenToLocalWrites, readStored, writeStored } from "../net/storage.ts";
import { ProfileFailure, type ProfileApi, type ProfileError } from "./api.ts";
import { displayCode, secretOf } from "./code.ts";
import { joiningBase, mergeProfiles, PROFILE_KEYS, sameProfile, type ProfileData } from "./merge.ts";

/** localStorage keys: this browser's code, and the entries as this browser and the gateway last had in common. */
export const PROFILE_CODE_KEY = "forge-table.profileCode";
export const PROFILE_BASE_KEY = "forge-table.profileBase";

/** Changes are collected this long before they are sent. */
const SAVE_DELAY_MS = 2000;
/** Another browser may save again and again while we merge; then the next change tries once more. */
const MAX_TRIES = 5;

export interface ProfileState {
  /** The code as shown to the player; null = settings stay in this browser only. */
  readonly code: string | null;
  readonly busy: boolean;
  /** Why the last attempt failed; null = everything is saved, or no code. */
  readonly error: ProfileError | null;
}

/**
 * Keeps this browser's settings and decks in step with the profile on the gateway (phase 065). The browser's own
 * storage stays what the client reads and writes; without a code, or without the gateway, nothing changes for it.
 */
export class ProfileSync {
  private state: ProfileState = { code: readStored("local", PROFILE_CODE_KEY), busy: false, error: null };
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private again = false;
  private applying = false;
  private readonly api: ProfileApi;
  private onApplied: (keys: ReadonlySet<string>) => void = () => {};

  constructor(api: ProfileApi) {
    this.api = api;
  }

  /** Called when entries of the browser's storage were replaced by newer ones from the gateway. */
  whenApplied(listener: (keys: ReadonlySet<string>) => void): void {
    this.onApplied = listener;
  }

  readonly snapshot = (): ProfileState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Watches for changes; returns the end of it. */
  start(): () => void {
    const onVisibility = () => void this.sync();
    listenToLocalWrites((key) => {
      if (this.applying || this.state.code === null || !PROFILE_KEYS.includes(key)) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.sync(), SAVE_DELAY_MS);
    });
    // Leaving the tab: save now. Coming back: take over what another device changed.
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(this.timer);
      listenToLocalWrites(null);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }

  /** Creates a profile from what this browser has. */
  async create(playerName: string | null): Promise<void> {
    await this.run(async () => {
      const local = readLocal();
      const secret = await this.api.create(local);
      this.remember(displayCode(playerName, secret), local);
      this.again = true; // something may have changed meanwhile
    });
  }

  /** Uses an existing profile here: its settings replace this browser's, decks of both are kept. */
  async connect(typed: string): Promise<void> {
    await this.run(async () => {
      const secret = secretOf(typed);
      if (secret === null) throw new ProfileFailure("unknownCode");
      const base = joiningBase(readLocal());
      await this.exchange(secret, base);
      this.set({ code: typed.trim() });
      writeStored("local", PROFILE_CODE_KEY, typed.trim());
    });
  }

  /** Back to this browser only. The profile stays on the gateway, everything here stays as it is. */
  disconnect(): void {
    clearTimeout(this.timer);
    writeStored("local", PROFILE_CODE_KEY, null);
    writeStored("local", PROFILE_BASE_KEY, null);
    this.set({ code: null, error: null });
  }

  /** Fetches, merges and saves. A call during another one runs after it. */
  async sync(): Promise<void> {
    if (this.state.busy) {
      this.again = true;
      return;
    }
    const secret = secretOf(this.state.code ?? "");
    if (secret === null) return;
    clearTimeout(this.timer);
    await this.run(() => this.exchange(secret, readBase()));
  }

  private async exchange(secret: string, base: ProfileData): Promise<void> {
    let remote = await this.api.load(secret);
    for (let i = 0; i < MAX_TRIES; i++) {
      const local = readLocal();
      const merged = mergeProfiles(base, local, remote.data);
      const newer = sameProfile(merged, remote.data)
        ? null
        : await this.api.save(secret, { revision: remote.revision, data: merged });
      if (newer === null) {
        this.apply(local, merged);
        return;
      }
      remote = newer;
    }
    this.again = true;
  }

  /** Writes the merged entries, except those changed here while the gateway was answering: they come next time. */
  private apply(before: ProfileData, merged: ProfileData): void {
    const now = readLocal();
    const base = new Map(Object.entries(merged));
    const applied = new Set<string>();
    for (const key of PROFILE_KEYS) {
      let common = merged[key];
      if (now[key] !== before[key]) {
        common = before[key];
        this.again = true;
      } else if (now[key] !== merged[key]) {
        this.applying = true;
        writeStored("local", key, merged[key] ?? null);
        this.applying = false;
        // Storage full: the old value is still there and must not look like a change made here.
        common = readStored("local", key) ?? undefined;
        applied.add(key);
      }
      if (common === undefined) base.delete(key);
      else base.set(key, common);
    }
    writeStored("local", PROFILE_BASE_KEY, JSON.stringify(Object.fromEntries(base)));
    if (applied.size > 0) this.onApplied(applied);
  }

  private remember(code: string, base: ProfileData): void {
    writeStored("local", PROFILE_BASE_KEY, JSON.stringify(base));
    writeStored("local", PROFILE_CODE_KEY, code);
    this.set({ code });
  }

  private async run(task: () => Promise<void>): Promise<void> {
    if (this.state.busy) return;
    this.set({ busy: true });
    let error: ProfileError | null = null;
    try {
      await task();
    } catch (e) {
      error = e instanceof ProfileFailure ? e.reason : "unavailable";
    }
    this.set({ busy: false, error });
    const again = this.again && error === null;
    this.again = false;
    if (again) await this.sync();
  }

  private set(change: Partial<ProfileState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((l) => l());
  }
}

function readLocal(): ProfileData {
  return Object.fromEntries(
    PROFILE_KEYS.flatMap((key) => {
      const value = readStored("local", key);
      return value === null ? [] : [[key, value] as const];
    }),
  );
}

function readBase(): ProfileData {
  try {
    const value: unknown = JSON.parse(readStored("local", PROFILE_BASE_KEY) ?? "{}");
    if (typeof value !== "object" || value === null) return {};
    return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}
