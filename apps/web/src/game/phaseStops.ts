import { PHASES, type Phase } from "@forge-table/protocol";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Where Forge should stop to give you priority with an empty stack (protocol action setPhaseStops).
 * A display preference only: Forge decides what a skipped phase means and still asks for attackers,
 * blockers, targets and whenever something is on the stack.
 */
export interface PhaseStops {
  readonly ownTurn: readonly Phase[];
  readonly opponentTurn: readonly Phase[];
}

export type TurnSide = keyof PhaseStops;

/** Default: stop in your own main phases only. */
export const DEFAULT_PHASE_STOPS: PhaseStops = { ownTurn: ["MAIN1", "MAIN2"], opponentTurn: [] };

/** Phases shown in the stop panel; Forge gives no priority in untap and (normally) cleanup. */
export const STOP_PHASES: readonly Phase[] = PHASES.filter((p) => p !== "UNTAP" && p !== "CLEANUP");

export const PHASE_STOPS_KEY = "forge-table.phaseStops";

const isPhase = (v: unknown): v is Phase => typeof v === "string" && (PHASES as readonly string[]).includes(v);

/** Stops saved in this browser, or the default if none (or unreadable). */
export function loadPhaseStops(): PhaseStops {
  const raw = readStored("local", PHASE_STOPS_KEY);
  if (raw === null) return DEFAULT_PHASE_STOPS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_PHASE_STOPS;
    const { ownTurn, opponentTurn } = parsed as Record<string, unknown>;
    if (!Array.isArray(ownTurn) || !Array.isArray(opponentTurn)) return DEFAULT_PHASE_STOPS;
    return { ownTurn: ownTurn.filter(isPhase), opponentTurn: opponentTurn.filter(isPhase) };
  } catch {
    return DEFAULT_PHASE_STOPS;
  }
}

export function savePhaseStops(stops: PhaseStops): void {
  writeStored("local", PHASE_STOPS_KEY, JSON.stringify(stops));
}

/** Switches the stop for one phase on one side; keeps turn order. */
export function togglePhaseStop(stops: PhaseStops, side: TurnSide, phase: Phase): PhaseStops {
  const current = stops[side];
  const next = current.includes(phase)
    ? current.filter((p) => p !== phase)
    : PHASES.filter((p) => p === phase || current.includes(p));
  return { ...stops, [side]: next };
}
