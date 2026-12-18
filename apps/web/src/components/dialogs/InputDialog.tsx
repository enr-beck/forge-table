import { useState } from "react";
import type { InputRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import type { DialogProps } from "./RequestDialog.tsx";

/** Free text or number; suggestions answer directly. Cancel replies `text: null`. */
export function InputDialog({ request, onReply }: DialogProps<InputRequest>) {
  const t = useT();
  const [value, setValue] = useState(request.initial ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onReply({ kind: "text", text: value });
      }}
    >
      <input
        className="input"
        aria-label={request.text || t("dialog.defaultTitle")}
        type={request.numeric ? "number" : "text"}
        value={value}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
      />
      {request.suggestions.length > 0 && (
        <div className="suggestions" role="group" aria-label={t("dialog.input.suggestions")}>
          {request.suggestions.map((s) => (
            <button key={s} type="button" className="button" onClick={() => onReply({ kind: "text", text: s })}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="modal__buttons">
        <button type="submit" className="button button--primary">
          {t("dialog.submit")}
        </button>
        <button type="button" className="button" onClick={() => onReply({ kind: "text", text: null })}>
          {t("dialog.cancel")}
        </button>
      </div>
    </form>
  );
}
