import { useState } from "react";
import type { ChooseRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { OptionLabel, OptionPreview, type DialogProps } from "./RequestDialog.tsx";

/**
 * Pick between min and max options. With max 1 a click on an option answers directly;
 * otherwise options are toggled and confirmed. min/max come from the request (protocol), not from rules.
 */
export function ChooseDialog({ request, cards, onReply }: DialogProps<ChooseRequest>) {
  const t = useT();
  const [selected, setSelected] = useState<number[]>([]);
  const single = request.max === 1 && request.min === 1;
  const countOk = selected.length >= request.min && selected.length <= request.max;

  if (request.max === 0) {
    return <RevealList request={request} cards={cards} onReply={onReply} />;
  }

  const toggle = (index: number) => {
    if (single) {
      onReply({ kind: "indices", indices: [index] });
      return;
    }
    setSelected((s) => {
      if (s.includes(index)) return s.filter((i) => i !== index);
      if (request.max === 1) return [index];
      return s.length >= request.max ? s : [...s, index];
    });
  };

  return (
    <>
      <ul className="options">
        {request.options.map((option, index) => (
          <li key={index}>
            <button
              type="button"
              className={`option ${selected.includes(index) ? "option--selected" : ""}`}
              aria-pressed={single ? undefined : selected.includes(index)}
              onClick={() => toggle(index)}
            >
              <OptionPreview option={option} cards={cards} />
              <span className="option__label">
                <OptionLabel option={option} cards={cards} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!single && (
        <div className="modal__buttons">
          <span className="muted">
            {t("dialog.choose.count", { n: selected.length, min: request.min, max: request.max })}
          </span>
          <button
            type="button"
            className="button button--primary"
            disabled={!countOk}
            onClick={() => onReply({ kind: "indices", indices: [...selected].sort((a, b) => a - b) })}
          >
            {t("dialog.submit")}
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Nothing to choose (max 0): Forge only shows cards, e.g. a revealed library card ("reveal").
 * The options are listed without selection; OK answers with no pick.
 */
function RevealList({ request, cards, onReply }: DialogProps<ChooseRequest>) {
  const t = useT();
  return (
    <>
      <ul className="options">
        {request.options.map((option, index) => (
          <li key={index} className="option option--static">
            <OptionPreview option={option} cards={cards} />
            <span className="option__label">
              <OptionLabel option={option} cards={cards} />
            </span>
          </li>
        ))}
      </ul>
      <div className="modal__buttons">
        <button
          type="button"
          className="button button--primary"
          onClick={() => onReply({ kind: "indices", indices: [] })}
        >
          {t("dialog.reveal.ok")}
        </button>
      </div>
    </>
  );
}
