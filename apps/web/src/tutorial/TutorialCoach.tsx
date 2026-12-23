import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { GameState } from "@forge-table/protocol";
import type { ButtonsState, PromptState, SelectionState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { useCardNames } from "../components/CardNames.tsx";
import { ManaText } from "../components/ManaCost.tsx";
import { placeBubble, union, type Box } from "./placement.ts";
import { AREAS, cardParams, LESSONS, noteFor, TOUR, type TutorialNote } from "./steps.ts";

/** Cards and panels move (a card flies to its place, a hand card is raised), so the places are measured again this often. */
const MEASURE_MS = 200;

/** Room around an outlined card or area, in px. */
const RING_PX = 6;

/**
 * The tutorial's notes (phase 080): first a tour of the table, then a note for whatever Forge asks in its practice
 * game. The cards and areas a note is about are outlined and the rest of the table is a little darker; the note stands
 * beside them. Nothing is locked: clicks go to the table as always, and the note follows the game.
 */
export function TutorialCoach({
  game,
  prompt,
  buttons,
  selection,
  onClose,
}: {
  game: GameState;
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  selection: SelectionState | null;
  onClose: () => void;
}) {
  const t = useT();
  const names = useCardNames();
  /** The stop of the tour; TOUR.length = over. */
  const [stop, setStop] = useState(0);
  const now = noteFor(game, prompt, buttons, selection);
  // Between two questions of Forge the last note stays, without its outlines: they would point at the past.
  const [last, setLast] = useState<TutorialNote | null>(null);
  if (now !== null && now.title !== last?.title) setLast(now);
  // A first move during the tour ends it: the player knows the way.
  const touring = stop < TOUR.length && game.turn <= 1 && (now === null || now.lesson === 1);
  const note = touring ? (TOUR[stop] ?? null) : (now ?? (last && { ...last, cardIds: [], areas: [], todo: null }));

  const bubble = useRef<HTMLElement>(null);
  const [rings, setRings] = useState<readonly Box[]>([]);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const selectors =
    note === null
      ? ""
      : [...note.areas.map((a) => AREAS[a]), ...note.cardIds.map((id) => `.table [data-card-id="${id}"]`)].join(", ");
  useLayoutEffect(() => {
    const measure = () => {
      const found = selectors === "" ? [] : [...document.querySelectorAll(selectors)];
      const boxes = found.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
      const next = boxes.map((r) => ({
        left: Math.round(r.left) - RING_PX,
        top: Math.round(r.top) - RING_PX,
        width: Math.round(r.width) + 2 * RING_PX,
        height: Math.round(r.height) + 2 * RING_PX,
      }));
      setRings((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      const own = bubble.current?.getBoundingClientRect();
      if (own === undefined) return;
      // Beside the whole prompt box, not only its outlined button: the box's other buttons stay free.
      const boxOfPrompt = found.map((el) => el.closest(AREAS.prompt)).find((el) => el !== null);
      const target = union([...next, ...(boxOfPrompt ? [boxOfPrompt.getBoundingClientRect()] : [])]);
      const spot = placeBubble(target, own, { width: window.innerWidth, height: window.innerHeight });
      setPlace((prev) => (prev?.left === spot.left && prev.top === spot.top ? prev : spot));
    };
    measure();
    const timer = window.setInterval(measure, MEASURE_MS);
    window.addEventListener("resize", measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", measure);
    };
  }, [selectors, note?.text]);

  // The tour's button has the focus, so Enter leads through it; afterwards the prompt's own buttons take it.
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (touring) next.current?.focus();
  }, [touring, stop]);

  if (note === null) return null;
  const params = { ...note.params, ...cardParams(names.of) };
  const style: CSSProperties = place === null ? { visibility: "hidden" } : place;
  return (
    <>
      <Spotlight rings={rings} />
      <aside ref={bubble} className="tutorial-note" aria-label={t("tutorial.title")} style={style}>
        <header className="tutorial-note__head">
          <span className="tutorial-note__progress">
            {touring
              ? t("tutorial.tourProgress", { n: stop + 1, total: TOUR.length })
              : note.lesson !== null
                ? t("tutorial.lessonProgress", { n: note.lesson, total: LESSONS })
                : t("tutorial.title")}
          </span>
          <button
            type="button"
            className="button button--ghost button--icon"
            aria-label={t("tutorial.close")}
            title={t("tutorial.close")}
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div aria-live="polite">
          <h2 className="tutorial-note__title">{t(note.title)}</h2>
          <p className="tutorial-note__text">
            <ManaText text={t(note.text, params)} />
          </p>
          {note.todo !== null && <p className="tutorial-note__todo">{t(note.todo, params)}</p>}
        </div>
        {touring && (
          <div className="tutorial-note__buttons">
            <button
              ref={next}
              type="button"
              className="button button--primary button--small"
              onClick={() => setStop(stop + 1)}
            >
              {t(stop === TOUR.length - 1 ? "tutorial.startPlaying" : "tutorial.next")}
            </button>
            {stop > 0 && (
              <button type="button" className="button button--small" onClick={() => setStop(stop - 1)}>
                {t("tutorial.back")}
              </button>
            )}
            <button type="button" className="button button--small" onClick={() => setStop(TOUR.length)}>
              {t("tutorial.skipTour")}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}

/** The dark layer with a hole and a ring for every outlined thing; clicks go through it. */
function Spotlight({ rings }: { rings: readonly Box[] }) {
  if (rings.length === 0) return null;
  return (
    <svg className="tutorial-spotlight" aria-hidden="true">
      <mask id="tutorial-holes">
        <rect width="100%" height="100%" fill="white" />
        {rings.map((r, i) => (
          <rect key={i} x={r.left} y={r.top} width={r.width} height={r.height} rx="8" fill="black" />
        ))}
      </mask>
      <rect className="tutorial-spotlight__shade" width="100%" height="100%" mask="url(#tutorial-holes)" />
      {rings.map((r, i) => (
        <rect
          key={i}
          className="tutorial-spotlight__ring"
          x={r.left}
          y={r.top}
          width={r.width}
          height={r.height}
          rx="8"
        />
      ))}
    </svg>
  );
}
