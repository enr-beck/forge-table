import type { Phase } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { STOP_PHASES, type PhaseStops, type TurnSide } from "../game/phaseStops.ts";
import { PhaseIcon } from "./PhaseIcon.tsx";

/** Top to bottom, like the two halves of the table. */
const SIDES: readonly TurnSide[] = ["opponentTurn", "ownTurn"];

/**
 * The strip between the two halves: the phases of the opponent's turn above the line, yours below it, the current
 * one highlighted. Every icon is also the switch for the stop there (coloured = on): only a preference sent to
 * Forge (setPhaseStops); Forge still asks whenever it needs a decision. The turn number is at the edge, with the
 * state of the whole game beside it as Forge reports it (phase 054): day or night once a card has started it, the
 * storm count from the first spell of the turn, and an extra turn while one is taken.
 */
export function PhaseBar({
  turn,
  stops,
  currentPhase,
  yourTurn,
  onToggle,
  dayTime = null,
  stormCount = 0,
  extraTurn = false,
}: {
  turn: number;
  stops: PhaseStops;
  currentPhase: string | null;
  /** Whose turn it is = in which row the current phase is highlighted; null = unknown. */
  yourTurn: boolean | null;
  onToggle: (side: TurnSide, phase: Phase) => void;
  dayTime?: "day" | "night" | null;
  stormCount?: number;
  extraTurn?: boolean;
}) {
  const t = useT();
  return (
    <section className="phase-bar" aria-label={t("stops.title")}>
      <div className="phase-bar__edge">
        <span className="phase-bar__turn">{t("table.turn", { turn })}</span>
        {extraTurn && (
          <span className="phase-bar__state phase-bar__state--extra" title={t("table.extraTurnTitle")}>
            {t("table.extraTurn")}
          </span>
        )}
        {dayTime !== null && (
          <span className={`phase-bar__state phase-bar__state--${dayTime}`} title={t(`table.${dayTime}Title`)}>
            <span aria-hidden="true">{dayTime === "day" ? "☀" : "☾"}</span> {t(`table.${dayTime}`)}
          </span>
        )}
        {stormCount > 0 && (
          <span className="phase-bar__state phase-bar__state--storm" title={t("table.stormTitle", { n: stormCount })}>
            {t("table.storm", { n: stormCount })}
          </span>
        )}
      </div>
      <div className="phase-bar__rows">
        {SIDES.map((side) => {
          const own = side === "ownTurn";
          const active = yourTurn === own;
          return (
            <div key={side} className={`phase-bar__row ${active ? "phase-bar__row--active" : ""}`}>
              <span className="phase-bar__side" title={t("stops.hint")}>
                {t(own ? "stops.own" : "stops.opponent")}
              </span>
              {STOP_PHASES.map((phase) => {
                const label = t(own ? "stops.toggleOwn" : "stops.toggleOpponent", {
                  phase: t.optional(`phase.${phase}`, phase),
                });
                const on = stops[side].includes(phase);
                const current = active && phase === currentPhase;
                return (
                  <button
                    key={phase}
                    type="button"
                    className={`phase-bar__phase ${current ? "phase-bar__phase--current" : ""}`}
                    aria-current={current ? "step" : undefined}
                    aria-pressed={on}
                    aria-label={label}
                    title={label}
                    onClick={() => onToggle(side, phase)}
                  >
                    <PhaseIcon phase={phase} on={on} />
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
