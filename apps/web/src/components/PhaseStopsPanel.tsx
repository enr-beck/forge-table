import type { Phase } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { STOP_PHASES, type PhaseStops, type TurnSide } from "../game/phaseStops.ts";
import { PhaseIcon } from "./PhaseIcon.tsx";

/**
 * Phase list with two stop toggles per phase (your turn / opponent's turn), current phase highlighted.
 * Only a preference sent to Forge (setPhaseStops); Forge still asks whenever it needs a decision.
 */
export function PhaseStopsPanel({
  stops,
  currentPhase,
  yourTurn,
  onToggle,
}: {
  stops: PhaseStops;
  currentPhase: string | null;
  /** Whose turn it is, to highlight the matching column; null = unknown. */
  yourTurn: boolean | null;
  onToggle: (side: TurnSide, phase: Phase) => void;
}) {
  const t = useT();
  const sides: readonly TurnSide[] = ["ownTurn", "opponentTurn"];
  return (
    <section className="phase-stops" aria-label={t("stops.title")}>
      <div className="phase-stops__head">
        <span className="phase-stops__title">{t("stops.title")}</span>
        <span className={`phase-stops__col ${yourTurn === true ? "phase-stops__col--active" : ""}`}>
          {t("stops.own")}
        </span>
        <span className={`phase-stops__col ${yourTurn === false ? "phase-stops__col--active" : ""}`}>
          {t("stops.opponent")}
        </span>
      </div>
      {STOP_PHASES.map((phase) => {
        const name = t.optional(`phase.${phase}`, phase);
        return (
          <div key={phase} className={`phase-stops__row ${phase === currentPhase ? "phase-stops__row--current" : ""}`}>
            <span className="phase-stops__name">{name}</span>
            {sides.map((side) => {
              const on = stops[side].includes(phase);
              return (
                <button
                  key={side}
                  type="button"
                  className="phase-stops__toggle"
                  aria-pressed={on}
                  aria-label={t(side === "ownTurn" ? "stops.toggleOwn" : "stops.toggleOpponent", { phase: name })}
                  onClick={() => onToggle(side, phase)}
                >
                  <PhaseIcon phase={phase} on={on} />
                </button>
              );
            })}
          </div>
        );
      })}
      <p className="phase-stops__hint muted">{t("stops.hint")}</p>
    </section>
  );
}
