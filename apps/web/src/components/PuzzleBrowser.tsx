import { useMemo, useState } from "react";
import type { PuzzleInfo } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { DIFFICULTIES, searchPuzzles } from "../puzzles/puzzles.ts";

/**
 * Forge's puzzles (phase 053) in a dialog: search in name and description, filter by Forge's difficulty, hide the
 * ones solved in this browser, pick one and start it. Every text of a puzzle comes from Forge's puzzle file.
 */
export function PuzzleBrowser({
  puzzles,
  solved,
  connected,
  onStart,
  onClose,
}: {
  /** null = the list is still on its way. */
  puzzles: readonly PuzzleInfo[] | null;
  solved: ReadonlySet<string>;
  connected: boolean;
  onStart: (puzzle: PuzzleInfo) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [hideSolved, setHideSolved] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const matches = useMemo(
    () => searchPuzzles(puzzles ?? [], query, difficulty, hideSolved ? solved : null),
    [puzzles, query, difficulty, hideSolved, solved],
  );

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal precons" role="dialog" aria-modal="true" aria-labelledby="puzzles-title">
        <h2 id="puzzles-title" className="modal__title">
          {t("puzzle.title")}
        </h2>
        <p className="muted small">{t("puzzle.intro")}</p>
        <div className="precons__filters">
          <input
            className="input"
            type="search"
            autoFocus
            aria-label={t("puzzle.search")}
            placeholder={t("puzzle.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="input"
            aria-label={t("puzzle.difficulty")}
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
          >
            <option value="">{t("puzzle.allDifficulties")}</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {difficultyLabel(t, d)}
              </option>
            ))}
          </select>
          <label className="puzzle__hide-solved">
            <input type="checkbox" checked={hideSolved} onChange={(e) => setHideSolved(e.target.checked)} />
            {t("puzzle.hideSolved")}
          </label>
        </div>
        {puzzles === null ? (
          <p className="muted">{t("puzzle.loading")}</p>
        ) : (
          <>
            <p className="muted small" aria-live="polite">
              {t("puzzle.count", { count: matches.length, solved: puzzles.filter((p) => solved.has(p.id)).length })}
            </p>
            <div className="choose-scroll">
              <ul className="decks__list">
                {matches.map((p) => (
                  <PuzzleRow
                    key={p.id}
                    puzzle={p}
                    solved={solved.has(p.id)}
                    picked={picked === p.id}
                    connected={connected}
                    onSelect={() => setPicked(picked === p.id ? null : p.id)}
                    onStart={() => onStart(p)}
                  />
                ))}
              </ul>
            </div>
          </>
        )}
        <div className="modal__buttons">
          <button type="button" className="button" onClick={onClose}>
            {t("puzzle.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function PuzzleRow({
  puzzle,
  solved,
  picked,
  connected,
  onSelect,
  onStart,
}: {
  puzzle: PuzzleInfo;
  solved: boolean;
  picked: boolean;
  connected: boolean;
  onSelect: () => void;
  onStart: () => void;
}) {
  const t = useT();
  const meta = [
    puzzle.difficulty === null ? null : difficultyLabel(t, puzzle.difficulty),
    puzzleGoal(t, puzzle),
    solved ? t("puzzle.solved") : null,
  ].filter((part) => part !== null);
  return (
    <li className={`decks__item precons__item ${picked ? "precons__item--picked" : ""}`}>
      <div className="precons__row">
        <button type="button" className="precons__select" aria-expanded={picked} onClick={onSelect}>
          <span className="precons__name">
            <strong>{puzzle.name}</strong>
            {solved && (
              <span className="puzzle__solved" aria-hidden="true">
                ✓
              </span>
            )}
          </span>
          <span className="muted small">{meta.join(" · ")}</span>
        </button>
      </div>
      {picked && (
        <div className="precons__details">
          {puzzle.description !== null && <p className="precons__description">{puzzle.description}</p>}
          <button
            type="button"
            className="button button--primary button--small"
            disabled={!connected}
            onClick={onStart}
          >
            {t("puzzle.start")}
          </button>
        </div>
      )}
    </li>
  );
}

type T = ReturnType<typeof useT>;

function difficultyLabel(t: T, difficulty: string): string {
  return t.optional(`puzzle.difficulty.${difficulty.toLowerCase()}`, difficulty);
}

/** "Win by turn 1"; Forge's own goal text for goals we have no translation for. */
export function puzzleGoal(t: T, puzzle: PuzzleInfo): string {
  const goal = t.optional(`puzzle.goal.${puzzle.goal.toLowerCase()}`, puzzle.goal);
  return t("puzzle.goalTurns", { goal, turns: puzzle.turns });
}
