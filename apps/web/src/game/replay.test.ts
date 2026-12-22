import { describe, expect, it } from "vitest";
import { differenceStep, firstHumanSeat, packAt, parsePickLog, pickedCards, poolAfter } from "./replay.ts";
import { initialState, reducer } from "./reducer.ts";
import { fixture, serverMessages } from "../test/fixtures.ts";

const replay = fixture("draftReplay").replay;
const log = fixture("draftLog").log;

describe("pick log file", () => {
  it("reads the downloaded file (pretty-printed JSON) and keeps only protocol fields", () => {
    const text = JSON.stringify({ ...log, extra: 1, picks: log.picks.map((p) => ({ ...p, note: "x" })) }, null, 2);
    expect(parsePickLog(text)).toEqual(log);
  });

  it("reads logs with a set per round, and older logs without setCodes (phase 052)", () => {
    const mixed = { ...log, setCodes: ["FDN", "DSK", "M21"] };
    expect(parsePickLog(JSON.stringify(mixed))).toEqual(mixed);
    const { setCodes: _setCodes, cube: _cube, ...old } = log;
    expect(parsePickLog(JSON.stringify(old))).toEqual({ ...old, setCodes: null, cube: null });
    expect(parsePickLog(JSON.stringify({ ...log, setCodes: "FDN" }))).toBeNull();
    const cube = { ...log, setCode: "", cube: { name: "Pauper night", cards: ["Shock|M21|1"] } };
    expect(parsePickLog(JSON.stringify(cube))).toEqual(cube);
    expect(parsePickLog(JSON.stringify({ ...log, cube: "Pauper night" }))).toBeNull();
  });

  it("refuses files that are not a pick log", () => {
    expect(parsePickLog("4 Lightning Bolt")).toBeNull();
    expect(parsePickLog("[]")).toBeNull();
    expect(parsePickLog(JSON.stringify({ format: 1, setCode: "FDN", seed: "2A", seats: [] }))).toBeNull();
    expect(parsePickLog(JSON.stringify({ ...log, seats: [{ seat: "x" }] }))).toBeNull();
  });
});

describe("paging through a replay", () => {
  it("shows each seat's pack and marks its pick", () => {
    expect(packAt(replay, 0, 1).cards).toEqual([1, 0]);
    expect(pickedCards(replay, 0, 0).map((c) => c.name)).toEqual(["Grizzly Bears"]);
    expect(pickedCards(replay, 0, 1).map((c) => c.name)).toEqual(["Liliana, Dreadhorde General"]);
    expect(pickedCards(replay, 1, 1)).toEqual([]);
    expect(packAt(replay, 9, 0)).toEqual({ seat: 0, cards: [], picked: [] });
  });

  it("grows the pool step by step", () => {
    expect(poolAfter(replay, 0, 0).map((c) => c.name)).toEqual(["Grizzly Bears"]);
    expect(poolAfter(replay, 1, 0).map((c) => c.name)).toEqual(["Grizzly Bears", "Grizzly Bears"]);
    expect(poolAfter(replay, 1, 1)).toHaveLength(1);
  });

  it("opens with the first person and names the step where Forge differs", () => {
    expect(firstHumanSeat(replay)).toBe(0);
    expect(differenceStep(replay, log)).toBeNull();
    const other = serverMessages.filter((m) => m.type === "draftReplay")[1];
    if (other?.type !== "draftReplay") throw new Error("second draftReplay fixture missing");
    expect(differenceStep(other.replay, log)).toBe(1);
  });
});

describe("replay state", () => {
  it("waits for the gateway, shows the replay, and closes", () => {
    let s = reducer(initialState, { type: "replayRequested", log });
    expect(s.replay).toEqual({ log, replay: null });
    s = reducer(s, { type: "server", message: fixture("draftReplay") });
    expect(s.replay?.replay).toBe(replay);
    s = reducer(s, { type: "closeReplay" });
    expect(s.replay).toBeNull();
    // A late answer after closing is dropped.
    expect(reducer(s, { type: "server", message: fixture("draftReplay") }).replay).toBeNull();
  });

  it("goes back to the start page with a notice when the gateway refuses", () => {
    let s = reducer(initialState, { type: "replayRequested", log });
    s = reducer(s, { type: "server", message: { type: "error", code: "replay_running", text: "still running" } });
    expect(s.replay).toBeNull();
    expect(s.notices.at(-1)?.code).toBe("replay_running");
  });
});
