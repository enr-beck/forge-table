import { useId } from "react";
import type { GameMode } from "@forge-table/protocol";
import { PLAYER_COUNTS } from "../../game/startChoices.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** Modes with up to four players (phase 050); the gateway refuses more than two in the others. */
const MULTIPLAYER_MODES: ReadonlySet<GameMode> = new Set<GameMode>([
  "commander",
  "brawl",
  "oathbreaker",
  "momirBasic",
  "moJhoSto",
]);
export const allowsMorePlayers = (mode: GameMode) => MULTIPLAYER_MODES.has(mode);

const MODES: readonly GameMode[] = [
  "constructed",
  "commander",
  "brawl",
  "oathbreaker",
  "tinyLeaders",
  "momirBasic",
  "moJhoSto",
];

/** The game mode (phase 039) and, where a mode allows more than two, the number of players. */
export function ModeBar({
  mode,
  onMode,
  players,
  onPlayers,
}: {
  mode: GameMode;
  onMode: (mode: GameMode) => void;
  players: number;
  onPlayers: (players: number) => void;
}) {
  const t = useT();
  const id = useId();
  return (
    <div className="start__mode-bar">
      <div className="start__mode" role="radiogroup" aria-labelledby={`${id}-mode`}>
        <span id={`${id}-mode`} className="field__label start__caps">
          {t("mode.label")}
        </span>
        <div className="segmented">
          {MODES.map((m) => (
            <label key={m} className="segmented__option">
              <input type="radio" name={`${id}-mode`} value={m} checked={mode === m} onChange={() => onMode(m)} />
              <span>{t(`mode.${m}`)}</span>
            </label>
          ))}
        </div>
      </div>
      {allowsMorePlayers(mode) && (
        <label className="field field--inline">
          <span className="field__label">{t("start.players")}</span>
          <select className="input" value={players} onChange={(e) => onPlayers(Number(e.target.value))}>
            {PLAYER_COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="muted small start__mode-hint">
        {t(`mode.${mode}Hint`)}
        {allowsMorePlayers(mode) && ` ${t("start.playersHint")}`}
      </p>
    </div>
  );
}
