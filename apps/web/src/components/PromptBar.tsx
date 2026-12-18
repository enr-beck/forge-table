import { useEffect, useRef } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { ButtonsState, PromptState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { ManaText } from "./ManaCost.tsx";

/** Forge's prompt text with its two buttons (labels, enabled and focus from Forge), plus concede. Undo is Forge's own second button ("Undo (n)") while it can undo. */
export function PromptBar({
  prompt,
  buttons,
  onAction,
  onConcede,
}: {
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  onAction: (action: ClientAction) => void;
  onConcede: () => void;
}) {
  const t = useT();
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!buttons) return;
    const target = buttons.focusOk ? okRef.current : cancelRef.current;
    target?.focus();
  }, [buttons]);

  return (
    <div className="prompt-bar" role="region" aria-label="prompt">
      <p className="prompt-bar__text" aria-live="polite">
        {prompt && prompt.text !== "" ? <ManaText text={prompt.text} /> : t("prompt.waiting")}
      </p>
      <div className="prompt-bar__buttons">
        {buttons && (
          <>
            <button
              ref={okRef}
              type="button"
              className="button button--primary"
              disabled={!buttons.okEnabled}
              onClick={() => onAction({ kind: "ok" })}
            >
              {buttons.okLabel ?? t("prompt.ok")}
            </button>
            <button
              ref={cancelRef}
              type="button"
              className="button"
              disabled={!buttons.cancelEnabled}
              onClick={() => onAction({ kind: "cancel" })}
            >
              {buttons.cancelLabel ?? t("prompt.cancel")}
            </button>
          </>
        )}
      </div>
      <div className="prompt-bar__extra">
        <button
          type="button"
          className="button"
          title={t("actions.passTurnHint")}
          onClick={() => onAction({ kind: "passUntilEndOfTurn" })}
        >
          {t("actions.passTurn")}
        </button>
        <button type="button" className="button button--danger" onClick={onConcede}>
          {t("actions.concede")}
        </button>
      </div>
    </div>
  );
}
