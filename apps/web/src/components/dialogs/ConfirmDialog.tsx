import type { ConfirmRequest } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import type { DialogProps } from "./RequestDialog.tsx";

export function ConfirmDialog({ request, cards, onReply }: DialogProps<ConfirmRequest>) {
  const t = useT();
  const shown = request.cardIds.flatMap((id) => {
    const c = cards.get(id);
    return c ? [c] : [];
  });
  return (
    <>
      {shown.length > 0 && (
        <div className="modal__cards">
          {shown.map((c) => (
            <Card key={c.id} card={c} compact />
          ))}
        </div>
      )}
      <div className="modal__buttons">
        <button
          type="button"
          className={`button ${request.defaultYes ? "button--primary" : ""}`}
          autoFocus={request.defaultYes}
          onClick={() => onReply({ kind: "confirm", yes: true })}
        >
          {request.yesLabel ?? t("dialog.yes")}
        </button>
        <button
          type="button"
          className={`button ${request.defaultYes ? "" : "button--primary"}`}
          autoFocus={!request.defaultYes}
          onClick={() => onReply({ kind: "confirm", yes: false })}
        >
          {request.noLabel ?? t("dialog.no")}
        </button>
      </div>
    </>
  );
}
