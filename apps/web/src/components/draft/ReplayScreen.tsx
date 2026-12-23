import { useCardNames } from "../CardNames.tsx";
import { useEffect, useState } from "react";
import type { DraftLog, DraftReplay } from "@forge-table/protocol";
import { draftCardState, packOrder } from "../../game/draft.ts";
import { differenceStep, firstHumanSeat, packAt, pickedCards, poolAfter } from "../../game/replay.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { RatingBadge, RatingSortSwitch, useDraftRatings } from "./DraftRatings.tsx";
import { PoolView } from "./DraftScreen.tsx";

/**
 * A past draft, pick by pick (phase 015): the pack in front of the chosen seat with its pick marked,
 * what every seat took in this step, and the chosen seat's pool so far. Everything shown comes from
 * Forge's replay of the pick log (draftReplay); this screen only pages through it.
 */
export function ReplayScreen({
  log,
  replay,
  onClose,
}: {
  log: DraftLog;
  replay: DraftReplay | null;
  onClose: () => void;
}) {
  const t = useT();
  if (!replay) {
    return (
      <div className="draft">
        <p className="muted" role="status">
          {t("replay.loading")}
        </p>
        <div className="lobby__buttons">
          <button type="button" className="button" onClick={onClose}>
            {t("replay.close")}
          </button>
        </div>
      </div>
    );
  }
  return <ReplayView log={log} replay={replay} onClose={onClose} />;
}

function ReplayView({ log, replay, onClose }: { log: DraftLog; replay: DraftReplay; onClose: () => void }) {
  const t = useT();
  const names = useCardNames();
  const { sortByRating } = useDraftRatings();
  const [stepIndex, setStepIndex] = useState(0);
  const [seat, setSeat] = useState(() => firstHumanSeat(replay));
  const last = replay.steps.length - 1;
  const go = (i: number) => setStepIndex(Math.max(0, Math.min(last, i)));

  // Arrow keys step through the draft (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
      if (e.key === "ArrowLeft") setStepIndex((i) => Math.max(0, i - 1));
      else if (e.key === "ArrowRight") setStepIndex((i) => Math.min(last, i + 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const step = replay.steps[stepIndex];
  const pack = packAt(replay, stepIndex, seat);
  const packCards = pack.cards.flatMap((i) => {
    const card = replay.cards[i];
    return card ? [card] : [];
  });
  const picked = new Set(pack.picked);
  const seatName = (s: number) => replay.seats.find((x) => x.seat === s)?.name ?? t("replay.seat", { n: s + 1 });
  const differs = differenceStep(replay, log);
  const pool = poolAfter(replay, stepIndex, seat);

  return (
    <div className="draft replay">
      <div className="draft__header">
        <h2>
          {replay.setCode === ""
            ? t("replay.titleCube", { cube: replay.setName })
            : t("replay.title", { set: replay.setName, code: replay.setCode })}
        </h2>
        <span className="muted">{t("replay.seed", { seed: replay.seed })}</span>
      </div>
      {differs !== null && (
        <p className="banner" role="alert">
          {t("replay.differs", { step: differs })}
        </p>
      )}

      {step ? (
        <>
          <div className="replay__controls">
            <button type="button" className="button" disabled={stepIndex === 0} onClick={() => go(stepIndex - 1)}>
              {t("replay.previous")}
            </button>
            <input
              type="range"
              className="replay__slider"
              min={0}
              max={last}
              value={stepIndex}
              aria-label={t("replay.step")}
              onChange={(e) => go(Number(e.target.value))}
            />
            <button type="button" className="button" disabled={stepIndex === last} onClick={() => go(stepIndex + 1)}>
              {t("replay.next")}
            </button>
            <span className="replay__position" role="status">
              {t("replay.position", { round: step.round, pick: step.pick, step: step.step, steps: last + 1 })}
            </span>
          </div>

          <ul className="draft__seats" aria-label={t("replay.seats")}>
            {replay.seats.map((s) => {
              const took = pickedCards(replay, stepIndex, s.seat);
              return (
                <li key={s.seat}>
                  <button
                    type="button"
                    className={`draft__seat replay__seat ${s.seat === seat ? "draft__seat--picking" : ""}`}
                    aria-pressed={s.seat === seat}
                    onClick={() => setSeat(s.seat)}
                  >
                    <span className="draft__seat-name">
                      {seatName(s.seat)}
                      {s.kind === "ai" && <span className="muted"> · {t("replay.ai")}</span>}
                    </span>
                    <span className="muted">
                      {took.length > 0 ? took.map((c) => names.of(c.name)).join(", ") : t("replay.noPick")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <section aria-label={t("replay.pack")}>
            <h3>{t("replay.packOf", { name: seatName(seat), n: packCards.length })}</h3>
            <RatingSortSwitch />
            {packCards.length === 0 ? (
              <p className="muted">{t("replay.noPack")}</p>
            ) : (
              <div className="draft__cards">
                {packOrder(packCards, sortByRating).map((i) => {
                  const card = packCards[i];
                  if (!card) return null;
                  const isPick = picked.has(i);
                  return (
                    <div
                      key={`${step.step}-${i}`}
                      className={`replay__card ${isPick ? "replay__card--picked" : ""}`}
                      {...(isPick && { "aria-label": t("replay.picked", { name: names.of(card.name) }) })}
                    >
                      <Card card={draftCardState(card, i)} printed />
                      <RatingBadge card={card} />
                      {isPick && <span className="replay__badge">{t("replay.pickedBadge")}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <PoolView pool={pool} title={t("replay.poolOf", { name: seatName(seat), n: pool.length })} />
        </>
      ) : (
        <p className="muted">{t("replay.empty")}</p>
      )}

      <div className="lobby__buttons">
        <button type="button" className="button" onClick={onClose}>
          {t("replay.close")}
        </button>
      </div>
    </div>
  );
}
