import { useState } from "react";
import type { DistributeRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { OptionLabel, OptionPreview, type DialogProps } from "./RequestDialog.tsx";
import { Card } from "../Card.tsx";

/**
 * Split `total` among targets with number fields. Combat damage starts with Forge's
 * automatic split and shows what is lethal for each creature (phase 017); anything else with the least Forge accepts
 * per target. Confirm waits until the whole total is assigned and every target has that least (phase 066); whether the
 * split is legal otherwise is decided by the gateway with Forge's numbers (invalid_reply).
 */
export function DistributeDialog({ request, cards, onReply }: DialogProps<DistributeRequest>) {
  const t = useT();
  const [amounts, setAmounts] = useState<readonly number[]>(
    () => request.suggested ?? request.targets.map(() => request.least),
  );
  const sum = amounts.reduce((a, b) => a + b, 0);
  const complete = sum === request.total && amounts.every((n) => n >= request.least);
  // The card dealing the damage (e.g. the attacker), with its current power, toughness and damage.
  const source = request.sourceId === null ? undefined : cards.get(request.sourceId);

  const setAmount = (index: number, raw: string) => {
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    setAmounts((a) => a.map((v, i) => (i === index ? n : v)));
  };

  return (
    <>
      {source && !source.hidden && (
        <div className="distribute-source">
          <span className="muted">{t("dialog.distribute.source")}</span>
          <Card card={source} compact />
        </div>
      )}
      <ul className="options">
        {request.targets.map((target, index) => (
          <li key={index} className="distribute-row">
            <OptionPreview option={target} cards={cards} />
            <label className="distribute-row__label">
              <span className="option__label">
                <OptionLabel option={target} cards={cards} />
              </span>
              {request.lethal?.[index] != null && (
                <span className="muted">{t("dialog.distribute.lethal", { n: request.lethal[index] })}</span>
              )}
              <input
                className="input input--number"
                type="number"
                min={request.least}
                value={amounts[index] ?? request.least}
                onChange={(e) => setAmount(index, e.target.value)}
              />
            </label>
          </li>
        ))}
      </ul>
      <p className={`distribute-sum ${complete ? "" : "distribute-sum--off"}`} aria-live="polite">
        {t("dialog.distribute.sum", { sum, total: request.total })}
        {request.least > 0 && ` · ${t("dialog.distribute.least", { n: request.least })}`}
      </p>
      <div className="modal__buttons">
        <button
          type="button"
          className="button button--primary"
          disabled={!complete}
          onClick={() => onReply({ kind: "amounts", amounts })}
        >
          {t("dialog.submit")}
        </button>
        {request.maySkip && (
          <button type="button" className="button" onClick={() => onReply({ kind: "amounts", amounts: null })}>
            {t("dialog.distribute.skip")}
          </button>
        )}
      </div>
    </>
  );
}
