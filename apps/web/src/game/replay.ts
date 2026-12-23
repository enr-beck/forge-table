import type { DraftCard, DraftLog, DraftReplay, DraftReplaySeatPack } from "@forge-table/protocol";

/**
 * Display helpers for the draft replay (phase 015). The packs, passing and AI picks come from Forge
 * through the gateway's draftReplay; these only page through that answer.
 */

/**
 * Reads a downloaded pick log file. Only checks that the file looks like one (so a wrong file gets a
 * clear message here); whether it fits a draft is for the gateway and Forge. null = not a pick log.
 */
export function parsePickLog(text: string): DraftLog | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(value)) return null;
  const { format, setCode, seed, seats, picks, setCodes, cube } = value;
  if (typeof format !== "number" || typeof setCode !== "string" || typeof seed !== "string") return null;
  if (!Array.isArray(seats) || !Array.isArray(picks)) return null;
  // Logs written before phase 052 have no setCodes (= setCode in every round).
  if (setCodes !== undefined && setCodes !== null && !Array.isArray(setCodes)) return null;
  // Logs of drafts from sets, and all older ones, have no cube.
  const hasCube = cube !== undefined && cube !== null;
  if (hasCube && !(isObject(cube) && typeof cube.name === "string" && Array.isArray(cube.cards))) return null;
  if (!seats.every((s) => isObject(s) && typeof s.seat === "number" && typeof s.kind === "string")) return null;
  if (!picks.every((p) => isObject(p) && typeof p.step === "number" && typeof p.seat === "number")) return null;
  // Send only the fields of the protocol: the gateway refuses unknown ones.
  return {
    format,
    setCode,
    seed,
    seats: seats.map((s: Record<string, unknown>) => ({
      seat: Number(s.seat),
      kind: s.kind === "ai" ? "ai" : "human",
      name: typeof s.name === "string" ? s.name : null,
    })),
    picks: picks.map((p: Record<string, unknown>) => ({
      step: Number(p.step),
      seat: Number(p.seat),
      index: typeof p.index === "number" ? p.index : -1,
      card: typeof p.card === "string" ? p.card : "",
      auto: p.auto === true,
    })),
    setCodes: Array.isArray(setCodes) ? setCodes.map(String) : null,
    cube:
      isObject(cube) && Array.isArray(cube.cards) ? { name: String(cube.name), cards: cube.cards.map(String) } : null,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The seat's pack at a step (index into replay.steps), or an empty one. */
export function packAt(replay: DraftReplay, stepIndex: number, seat: number): DraftReplaySeatPack {
  return replay.steps[stepIndex]?.packs.find((p) => p.seat === seat) ?? { seat, cards: [], picked: [] };
}

/** Cards the seat took in this step, in pick order. */
export function pickedCards(replay: DraftReplay, stepIndex: number, seat: number): DraftCard[] {
  const pack = packAt(replay, stepIndex, seat);
  return pack.picked.flatMap((pos) => {
    const card = replay.cards[pack.cards[pos] ?? -1];
    return card ? [card] : [];
  });
}

/** The seat's pool after the given step (its picks of every step up to and including it), in pick order. */
export function poolAfter(replay: DraftReplay, stepIndex: number, seat: number): DraftCard[] {
  const pool: DraftCard[] = [];
  for (let i = 0; i <= stepIndex && i < replay.steps.length; i++) pool.push(...pickedCards(replay, i, seat));
  return pool;
}

/** The seat a replay opens with: the first person in the draft (the AI seats are less interesting), else seat 0. */
export function firstHumanSeat(replay: DraftReplay): number {
  return replay.seats.find((s) => s.kind === "human")?.seat ?? 0;
}

/** A pick log of the uploaded file names a pick that the replay did not reproduce: 1-based step number of it, else null. */
export function differenceStep(replay: DraftReplay, log: DraftLog | null): number | null {
  if (replay.firstDifference === null) return null;
  return log?.picks[replay.firstDifference]?.step ?? replay.picks[replay.firstDifference]?.step ?? null;
}
