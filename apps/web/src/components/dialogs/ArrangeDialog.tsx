import { useCardNames } from "../CardNames.tsx";
import { useState } from "react";
import type { ArrangeRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import type { DialogProps } from "./RequestDialog.tsx";

type Place = "top" | "bottom";
type Places = Readonly<Record<Place, readonly number[]>>;

/**
 * Scry: the looked-at cards lie on the top or the bottom of the library, drawn like the library itself: the first
 * card of the upper list is drawn next, the last one of the lower list is the very last card. Starts with
 * everything where it is (on top). Reply: indices into the request's cards per place.
 */
export function ArrangeDialog({ request, onReply }: Pick<DialogProps<ArrangeRequest>, "request" | "onReply">) {
  const t = useT();
  const names = useCardNames();
  const [places, setPlaces] = useState<Places>(() => {
    const all = request.cards.map((_, i) => i);
    return request.toTop ? { top: all, bottom: [] } : { top: [], bottom: all };
  });

  const swap = (place: Place, pos: number, delta: number) =>
    setPlaces((p) => {
      const next = [...p[place]];
      const [index] = next.splice(pos, 1);
      if (index === undefined) return p;
      next.splice(pos + delta, 0, index);
      return { ...p, [place]: next };
    });
  // Past the rest of the library: from the end of the upper list to the start of the lower one and back.
  const toBottom = (index: number) =>
    setPlaces((p) => ({ top: p.top.filter((i) => i !== index), bottom: [index, ...p.bottom] }));
  const toTop = (index: number) =>
    setPlaces((p) => ({ top: [...p.top, index], bottom: p.bottom.filter((i) => i !== index) }));

  const list = (place: Place) => (
    <section className="arrange__place" aria-label={t(`dialog.arrange.${place}`)}>
      <h3 className="modal__subtitle">{t(`dialog.arrange.${place}`)}</h3>
      {places[place].length === 0 && <p className="arrange__empty">{t("dialog.arrange.empty")}</p>}
      <ol className="order-list">
        {places[place].map((index, pos) => {
          const card = request.cards[index];
          if (!card) return null;
          const last = pos === places[place].length - 1;
          return (
            <li key={index} className="order-list__item">
              <Card card={card} compact />
              <span className="option__label">
                {card.name ? names.of(card.name) : t("dialog.hiddenOption")}
                {place === "top" && pos === 0 && <span className="arrange__note">{t("dialog.arrange.first")}</span>}
                {place === "bottom" && last && <span className="arrange__note">{t("dialog.arrange.last")}</span>}
              </span>
              <button
                type="button"
                className="button"
                aria-label={t("dialog.order.up")}
                disabled={pos === 0}
                onClick={() => swap(place, pos, -1)}
              >
                ▲
              </button>
              <button
                type="button"
                className="button"
                aria-label={t("dialog.order.down")}
                disabled={last}
                onClick={() => swap(place, pos, 1)}
              >
                ▼
              </button>
              {place === "top" && request.toBottom && (
                <button type="button" className="button" onClick={() => toBottom(index)}>
                  {t("dialog.arrange.toBottom")}
                </button>
              )}
              {place === "bottom" && request.toTop && (
                <button type="button" className="button" onClick={() => toTop(index)}>
                  {t("dialog.arrange.toTop")}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );

  return (
    <>
      {request.toTop && list("top")}
      <p className="arrange__rest">{t("dialog.arrange.rest")}</p>
      {request.toBottom && list("bottom")}
      <div className="modal__buttons">
        <button
          type="button"
          className="button button--primary"
          onClick={() => onReply({ kind: "arrangement", top: places.top, bottom: places.bottom })}
        >
          {t("dialog.submit")}
        </button>
      </div>
    </>
  );
}
