import { useEffect, useRef } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { ButtonsState, PromptState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { ManaText } from "./ManaCost.tsx";

/**
 * After a click on OK, further OK clicks are ignored for this long. Forge often shows the next prompt
 * within a few milliseconds, so the second click of a double click would answer a prompt nobody has read.
 */
export const OK_LOCK_MS = 300;

/** Forge's prompt text with its two buttons (labels, enabled and focus from Forge), plus concede. Undo is Forge's own second button ("Undo (n)") while it can undo. */
export function PromptBar({
  prompt,
  buttons,
  onAction,
  onConcede,
  autoPay = null,
  autoPass = null,
}: {
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  onAction: (action: ClientAction) => void;
  onConcede: () => void;
  /** The "auto mana usage" setting; null = no switch. */
  autoPay?: { readonly on: boolean; readonly onChange: (on: boolean) => void } | null;
  /** The "auto-pass when I can't respond" setting; null = no switch. */
  autoPass?: { readonly on: boolean; readonly onChange: (on: boolean) => void } | null;
}) {
  const t = useT();
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const lastOk = useRef(-Infinity);

  // Ignored, not disabled: a disabled button would lose the keyboard focus.
  const clickOk = () => {
    const now = performance.now();
    if (now - lastOk.current < OK_LOCK_MS) return;
    lastOk.current = now;
    onAction({ kind: "ok" });
  };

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
              onClick={clickOk}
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
      {autoPay && (
        <label className="setting" title={t("settings.autoPayHint")}>
          <input type="checkbox" checked={autoPay.on} onChange={(e) => autoPay.onChange(e.target.checked)} />
          <span>{t("settings.autoPay")}</span>
        </label>
      )}
      {autoPass && (
        <label className="setting" title={t("settings.autoPassHint")}>
          <input type="checkbox" checked={autoPass.on} onChange={(e) => autoPass.onChange(e.target.checked)} />
          <span>{t("settings.autoPass")}</span>
        </label>
      )}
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
