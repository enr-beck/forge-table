import { useState } from "react";
import type { DistributeRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { OptionLabel, OptionPreview, type DialogProps } from "./RequestDialog.tsx";
import { Card } from "../Card.tsx";

/**
 * Split `total` among targets with number fields. Combat damage starts with Forge's
 * automatic split and shows what is lethal for each creature (phase 017). The sum is shown; whether a split is legal
 * is decided by the gateway with Forge's numbers (invalid_reply), so the client does not block a reply.
 */
export function DistributeDialog({ request, cards, onReply }: DialogProps<DistributeRequest>) {
  const t = useT();
  const [amounts, setAmounts] = useState<readonly number[]>(() => request.suggested ?? request.targets.map(() => 0));
  const sum = amounts.reduce((a, b) => a + b, 0);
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
                min={0}
                value={amounts[index] ?? 0}
                onChange={(e) => setAmount(index, e.target.value)}
              />
            </label>
          </li>
        ))}
      </ul>
      <p className={`distribute-sum ${sum === request.total ? "" : "distribute-sum--off"}`} aria-live="polite">
        {t("dialog.distribute.sum", { sum, total: request.total })}
      </p>
      <div className="modal__buttons">
        <button type="button" className="button button--primary" onClick={() => onReply({ kind: "amounts", amounts })}>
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
