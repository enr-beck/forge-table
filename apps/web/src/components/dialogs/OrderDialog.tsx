import { useState } from "react";
import type { OrderRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { OptionLabel, OptionPreview, type DialogProps } from "./RequestDialog.tsx";

/**
 * Order items with up/down buttons (first = top). If the request allows fewer than all items
 * (min/max), items can be moved out of / back into the order. If none is needed (surveil: "cards to put in the
 * graveyard"), nothing is chosen at first. Reply: original indices in the chosen order.
 */
export function OrderDialog({ request, cards, onReply }: DialogProps<OrderRequest>) {
  const t = useT();
  const all = request.items.map((_, i) => i);
  const [chosen, setChosen] = useState<number[]>(request.min > 0 && all.length <= request.max ? all : []);
  const unused = all.filter((i) => !chosen.includes(i));
  const canChangeSet = request.min < request.items.length || request.max < request.items.length;
  const countOk = chosen.length >= request.min && chosen.length <= request.max;

  const move = (pos: number, delta: number) =>
    setChosen((c) => {
      const next = [...c];
      const target = pos + delta;
      const a = next[pos];
      const b = next[target];
      if (a === undefined || b === undefined) return c;
      next[pos] = b;
      next[target] = a;
      return next;
    });

  return (
    <>
      <h3 className="modal__subtitle">{t("dialog.order.chosen")}</h3>
      <ol className="order-list">
        {chosen.map((index, pos) => {
          const item = request.items[index];
          if (!item) return null;
          return (
            <li key={index} className="order-list__item">
              <OptionPreview option={item} cards={cards} />
              <span className="option__label">
                <OptionLabel option={item} cards={cards} />
              </span>
              <button
                type="button"
                className="button"
                aria-label={t("dialog.order.up")}
                disabled={pos === 0}
                onClick={() => move(pos, -1)}
              >
                ▲
              </button>
              <button
                type="button"
                className="button"
                aria-label={t("dialog.order.down")}
                disabled={pos === chosen.length - 1}
                onClick={() => move(pos, 1)}
              >
                ▼
              </button>
              {canChangeSet && (
                <button type="button" className="button" onClick={() => setChosen(chosen.filter((i) => i !== index))}>
                  {t("dialog.order.remove")}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {canChangeSet && unused.length > 0 && (
        <>
          <h3 className="modal__subtitle">{t("dialog.order.unused")}</h3>
          <ul className="order-list">
            {unused.map((index) => {
              const item = request.items[index];
              if (!item) return null;
              return (
                <li key={index} className="order-list__item">
                  <OptionPreview option={item} cards={cards} />
                  <span className="option__label">
                    <OptionLabel option={item} cards={cards} />
                  </span>
                  <button
                    type="button"
                    className="button"
                    disabled={chosen.length >= request.max}
                    onClick={() => setChosen([...chosen, index])}
                  >
                    {t("dialog.order.add")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="modal__buttons">
        <button
          type="button"
          className="button button--primary"
          disabled={!countOk}
          onClick={() => onReply({ kind: "indices", indices: chosen })}
        >
          {t("dialog.submit")}
        </button>
      </div>
    </>
  );
}
