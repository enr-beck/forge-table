import { useCallback, useRef, useState } from "react";
import type { ClientAction, PassUntilState, Phase, PlayerState } from "@forge-table/protocol";
import { useT, type Translator } from "../i18n/I18nContext.tsx";
import { STOP_PHASES } from "../game/phaseStops.ts";
import { PhaseIcon } from "./PhaseIcon.tsx";
import { useDismiss } from "./useDismiss.ts";

/** "End step (Sam)", for the heading of the grid and for the prompt while Forge passes. */
export function passUntilTarget(
  t: Translator,
  target: PassUntilState,
  players: readonly PlayerState[],
  youId: number | null,
): string {
  const name = players.find((p) => p.id === target.playerId)?.name ?? "";
  return t("passUntil.target", {
    phase: t.optional(`phase.${target.phase}`, target.phase),
    player: target.playerId === youId ? t("passUntil.you") : name,
  });
}

/**
 * The button "Pass until …" with its grid: a row per player still in the game (yours last, like the table), a column
 * per phase. One click there and Forge passes until it gets to that phase (phase 076). The heading names what is under
 * the mouse or has the focus.
 */
export function PassUntil({
  players,
  youId,
  disabled,
  onAction,
}: {
  players: readonly PlayerState[];
  youId: number | null;
  disabled: boolean;
  onAction: (action: ClientAction) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pointed, setPointed] = useState<PassUntilState | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const shown = open && !disabled;
  useDismiss(root, shown, close);
  const playing = players.filter((p) => !p.out);
  const rows = [...playing.filter((p) => p.id !== youId), ...playing.filter((p) => p.id === youId)];
  const choose = (playerId: number, phase: Phase) => {
    setOpen(false);
    setPointed(null);
    onAction({ kind: "passUntil", playerId, phase });
  };
  return (
    <div className="pass-until" ref={root}>
      <button
        type="button"
        className="button"
        title={t("passUntil.hint")}
        aria-expanded={shown}
        disabled={disabled}
        onClick={() => setOpen(!shown)}
      >
        {t("passUntil.open")}
      </button>
      {shown && (
        <div className="pass-until__grid" role="group" aria-label={t("passUntil.open")}>
          <p className="pass-until__title">
            {pointed === null
              ? t("passUntil.open")
              : t("passUntil.title", { target: passUntilTarget(t, pointed, players, youId) })}
          </p>
          {rows.map((player) => (
            <div key={player.id} className="pass-until__row">
              <span className="pass-until__name" title={player.name}>
                {player.id === youId ? t("stops.own") : player.name}
              </span>
              {STOP_PHASES.map((phase) => {
                const target = { playerId: player.id, phase };
                return (
                  <button
                    key={phase}
                    type="button"
                    className="phase-bar__phase pass-until__phase"
                    aria-label={passUntilTarget(t, target, players, youId)}
                    onMouseEnter={() => setPointed(target)}
                    onMouseLeave={() => setPointed(null)}
                    onFocus={() => setPointed(target)}
                    onClick={() => choose(player.id, phase)}
                  >
                    <PhaseIcon phase={phase} on={false} />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
