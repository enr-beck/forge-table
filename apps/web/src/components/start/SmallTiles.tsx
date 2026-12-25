import { useEffect, useId, useRef, useState } from "react";
import type { ClientMessage, DraftLog, PuzzleInfo, ScenarioInfo } from "@forge-table/protocol";
import { parsePickLog } from "../../game/replay.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { readSolved } from "../../puzzles/puzzles.ts";
import { TUTORIAL_ID } from "../../tutorial/steps.ts";
import { PuzzleBrowser } from "../PuzzleBrowser.tsx";
import { ScenarioList, scenarioLabel } from "../ScenarioBrowser.tsx";
import { TileIcon } from "../TileIcon.tsx";
import { useLatest } from "../useLatest.ts";

/** The gateway's test scenario (phase 059, dev.sh --scenario). */
export function ScenarioTile({
  scenario,
  connected,
  onStart,
}: {
  scenario: ScenarioInfo;
  connected: boolean;
  onStart: () => void;
}) {
  const t = useT();
  return (
    <section className="start__tile start__tile--small start__tile--scenario">
      <h3 className="start__tile-title">
        <TileIcon kind="puzzle" />
        {t("start.scenario", { name: scenarioLabel(t, scenario.name) })}
      </h3>
      {scenario.goal !== "" && <p className="muted">{scenario.goal}</p>}
      <div className="start__actions">
        <button type="button" className="button button--primary" disabled={!connected} onClick={onStart}>
          {t("start.startScenario")}
        </button>
      </div>
    </section>
  );
}

/** The tutorial for new players (phase 080). */
export function TutorialTile({ connected, onStart }: { connected: boolean; onStart: () => void }) {
  const t = useT();
  const [done] = useState(() => readSolved().has(TUTORIAL_ID));
  return (
    <section className="start__tile start__tile--small start__tile--tutorial">
      <h3 className="start__tile-title">
        <TileIcon kind="tutorial" />
        {t("start.tutorial")}
      </h3>
      <p className="muted">{t("start.tutorialHint")}</p>
      {done && <p className="muted small">✓ {t("start.tutorialDone")}</p>}
      <div className="start__actions">
        <button type="button" className="button" disabled={!connected} onClick={onStart}>
          {t("start.startTutorial")}
        </button>
      </div>
    </section>
  );
}

/**
 * The test scenarios (phase 066, dev.sh --scenarios): the last tile, across the whole width, with the list in it. It
 * asks for the list whenever the start page shows or the connection comes back, so an edited or new file shows without
 * a restart.
 */
export function ScenariosTile({
  connected,
  scenarios,
  onSend,
  onStart,
}: {
  connected: boolean;
  scenarios: readonly ScenarioInfo[] | null;
  onSend: (message: ClientMessage) => void;
  onStart: (scenario: string) => void;
}) {
  const t = useT();
  const send = useLatest(onSend);
  useEffect(() => {
    if (connected) send.current({ type: "getScenarios" });
  }, [connected, send]);
  return (
    <section className="start__tile start__tile--small start__tile--scenario start__tile--wide">
      <h3 className="start__tile-title">
        <TileIcon kind="puzzle" />
        {t("start.scenarios")}
      </h3>
      <p className="muted">{t("start.scenariosHint")}</p>
      <ScenarioList scenarios={scenarios} current={null} connected={connected} onStart={onStart} />
    </section>
  );
}

/** Forge's puzzles (phase 053): a button that opens the list. */
export function PuzzleTile({
  connected,
  puzzles,
  onSend,
  onStart,
}: {
  connected: boolean;
  puzzles: readonly PuzzleInfo[] | null;
  onSend: (message: ClientMessage) => void;
  onStart: (puzzleId: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [solved] = useState(readSolved);
  // The list is a dialog of its own, outside the tile: the tile is a layer of its own for its pattern.
  return (
    <>
      <section className="start__tile start__tile--small start__tile--puzzle">
        <h3 className="start__tile-title">
          <TileIcon kind="puzzle" />
          {t("start.puzzles")}
        </h3>
        <p className="muted">{t("start.puzzlesHint")}</p>
        <div className="start__actions">
          <button
            type="button"
            className="button"
            disabled={!connected}
            onClick={() => {
              if (puzzles === null) onSend({ type: "getPuzzles" });
              setOpen(true);
            }}
          >
            {t("start.choosePuzzle")}
          </button>
        </div>
      </section>
      {open && (
        <PuzzleBrowser
          puzzles={puzzles}
          solved={solved}
          connected={connected}
          onStart={(p) => onStart(p.id)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Opens a downloaded pick log (phase 015). Only checks that the file is one; the gateway replays it. */
export function ReplayTile({ connected, onReplay }: { connected: boolean; onReplay: (log: DraftLog) => void }) {
  const t = useT();
  const id = useId();
  const [wrongFile, setWrongFile] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const open = async (file: File | undefined) => {
    if (!file) return;
    const log = parsePickLog(await file.text());
    setWrongFile(log === null);
    if (log) onReplay(log);
  };
  return (
    <section className="start__tile start__tile--small start__tile--replay">
      <h3 className="start__tile-title">
        <TileIcon kind="replay" />
        {t("start.replay")}
      </h3>
      <p className="muted" id={`${id}-hint`}>
        {t("start.replayHint")}
      </p>
      <div className="start__actions">
        <button type="button" className="button" disabled={!connected} onClick={() => file.current?.click()}>
          {t("start.replayOpen")}
        </button>
        <input
          ref={file}
          type="file"
          hidden
          accept=".json,application/json"
          disabled={!connected}
          aria-label={t("start.replayFile")}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = ""; // the same file can be opened again
          }}
        />
        {wrongFile && (
          <p className="muted" role="alert">
            {t("start.replayWrongFile")}
          </p>
        )}
      </div>
    </section>
  );
}
