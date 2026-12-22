import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DECKS_KEY } from "../decks/deckStore.ts";
import { writeStored } from "../net/storage.ts";
import { ProfileFailure, type ProfileApi, type StoredProfile } from "./api.ts";
import type { ProfileData } from "./merge.ts";
import { PROFILE_CODE_KEY, ProfileSync } from "./profileSync.ts";

const SOUNDS = "forge-table.sounds";
const ZOOM = "forge-table.handZoom";
const SECRET = "K7QM3XPD9RTV";

/** The gateway's side, in memory. */
class FakeGateway implements ProfileApi {
  stored: StoredProfile | null = null;
  online = true;
  saves = 0;
  /** Runs once while the next load is on its way. */
  during: (() => void) | null = null;

  create(data: ProfileData): Promise<string> {
    this.stored = { revision: 1, data };
    return Promise.resolve(SECRET);
  }
  async load(secret: string): Promise<StoredProfile> {
    await Promise.resolve();
    if (!this.online) throw new ProfileFailure("unavailable");
    if (secret !== SECRET || this.stored === null) throw new ProfileFailure("unknownCode");
    return this.stored;
  }
  async save(_secret: string, profile: StoredProfile): Promise<StoredProfile | null> {
    await Promise.resolve();
    this.during?.();
    this.during = null;
    if (this.stored?.revision !== profile.revision) return this.stored;
    this.saves++;
    this.stored = { revision: profile.revision + 1, data: profile.data };
    return null;
  }
  /** Another device saves. */
  change(data: ProfileData) {
    this.stored = { revision: (this.stored?.revision ?? 0) + 1, data };
  }
}

let gateway: FakeGateway;
let applied: string[];
let stop: () => void;

function browser(): ProfileSync {
  const sync = new ProfileSync(gateway);
  sync.whenApplied((keys) => applied.push(...keys));
  stop = sync.start();
  return sync;
}

beforeEach(() => {
  vi.useFakeTimers();
  gateway = new FakeGateway();
  applied = [];
  stop = () => {};
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  localStorage.clear();
});

describe("profile on the gateway (phase 065)", () => {
  it("brings settings and decks to a new address", async () => {
    localStorage.setItem(SOUNDS, "off");
    localStorage.setItem(DECKS_KEY, "[]");
    localStorage.setItem("forge-table.unrelated", "x");
    const old = browser();
    await old.create("Enrico");
    const code = old.snapshot().code;
    expect(code).toBe("Enrico-K7QM-3XPD-9RTV");
    expect(gateway.stored?.data).toEqual({ [SOUNDS]: "off", [DECKS_KEY]: "[]" });

    stop();
    localStorage.clear(); // a new address starts with empty storage
    const fresh = browser();
    await fresh.connect(code ?? "");
    expect(localStorage.getItem(SOUNDS)).toBe("off");
    expect(applied).toContain(SOUNDS);
    expect(fresh.snapshot()).toEqual({ code, busy: false, error: null });
    expect(localStorage.getItem(PROFILE_CODE_KEY)).toBe(code);
  });

  it("saves changes a moment later, several at once, and nothing without a code", async () => {
    const sync = browser();
    writeStored("local", SOUNDS, "off");
    await vi.advanceTimersByTimeAsync(5000);
    expect(gateway.stored).toBeNull();
    await sync.create(null);
    writeStored("local", SOUNDS, "on");
    writeStored("local", ZOOM, "120");
    await vi.advanceTimersByTimeAsync(5000);
    expect(gateway.saves).toBe(1);
    expect(gateway.stored?.data).toEqual({ [SOUNDS]: "on", [ZOOM]: "120" });
  });

  it("takes over another device's change without sending it back", async () => {
    const sync = browser();
    await sync.create(null);
    gateway.change({ [ZOOM]: "80" });
    await sync.sync();
    await vi.advanceTimersByTimeAsync(5000);
    expect(localStorage.getItem(ZOOM)).toBe("80");
    expect(gateway.saves).toBe(0);
  });

  it("merges when another device saves at the same moment", async () => {
    const sync = browser();
    await sync.create(null);
    writeStored("local", SOUNDS, "off");
    gateway.during = () => gateway.change({ [ZOOM]: "80" });
    await sync.sync();
    expect(gateway.stored?.data).toEqual({ [SOUNDS]: "off", [ZOOM]: "80" });
    expect(localStorage.getItem(ZOOM)).toBe("80");
  });

  it("keeps a deck added here while the gateway answers, together with the other device's", async () => {
    const deck = (id: string) => ({ id, name: id, text: "", format: null, updatedAt: 1 });
    const sync = browser();
    localStorage.setItem(DECKS_KEY, JSON.stringify([deck("a")]));
    await sync.create(null);
    gateway.change({ [DECKS_KEY]: JSON.stringify([deck("a"), deck("theirs")]) });
    writeStored("local", SOUNDS, "off"); // something to save, so that `during` runs
    gateway.during = () => writeStored("local", DECKS_KEY, JSON.stringify([deck("a"), deck("mine")]));
    await sync.sync();
    await vi.advanceTimersByTimeAsync(5000);
    const all = JSON.parse(gateway.stored?.data[DECKS_KEY] ?? "[]") as { id: string }[];
    expect(all.map((d) => d.id).sort()).toEqual(["a", "mine", "theirs"]);
    expect(localStorage.getItem(DECKS_KEY)).toBe(gateway.stored?.data[DECKS_KEY]);
  });

  it("offline: reports it, loses nothing, and catches up later", async () => {
    const sync = browser();
    await sync.create(null);
    gateway.online = false;
    writeStored("local", SOUNDS, "off");
    await vi.advanceTimersByTimeAsync(5000);
    expect(sync.snapshot().error).toBe("unavailable");
    expect(localStorage.getItem(SOUNDS)).toBe("off");
    gateway.online = true;
    await sync.sync();
    expect(sync.snapshot().error).toBeNull();
    expect(gateway.stored?.data).toEqual({ [SOUNDS]: "off" });
  });

  it("a wrong code changes nothing", async () => {
    const sync = browser();
    localStorage.setItem(SOUNDS, "off");
    for (const typed of ["Enrico", "AAAA-BBBB-CCCC"]) {
      await sync.connect(typed);
      expect(sync.snapshot()).toEqual({ code: null, busy: false, error: "unknownCode" });
    }
    expect(localStorage.getItem(SOUNDS)).toBe("off");
  });

  it("stops syncing on request and keeps everything here", async () => {
    const sync = browser();
    localStorage.setItem(SOUNDS, "off");
    await sync.create(null);
    sync.disconnect();
    writeStored("local", SOUNDS, "on");
    await vi.advanceTimersByTimeAsync(5000);
    expect(gateway.saves).toBe(0);
    expect(localStorage.getItem(SOUNDS)).toBe("on");
    expect(localStorage.getItem(PROFILE_CODE_KEY)).toBeNull();
  });
});
