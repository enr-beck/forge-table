import { useEffect, useRef, type ReactNode } from "react";
import type { ClientAction } from "@forge-table/protocol";
import type { ButtonsState, PromptState, TipState } from "../game/reducer.ts";
import { useT, type Translator } from "../i18n/I18nContext.tsx";
import { ManaText } from "./ManaCost.tsx";
import { Card } from "./Card.tsx";

/**
 * After a click on OK, further OK clicks are ignored for this long. Forge often shows the next prompt
 * within a few milliseconds, so the second click of a double click would answer a prompt nobody has read.
 */
export const OK_LOCK_MS = 300;

/**
 * Forge's prompt text with its two buttons (labels, enabled and focus from Forge), at the bottom right of the table.
 * Undo is Forge's own second button ("Undo (n)") while it can undo. Forge's plain priority prompt only repeats what
 * the table shows (priority, turn, phase, stack): a short sentence instead, Forge's text as its tooltip.
 * Forge leaves that prompt standing after you passed, so the sentence also depends on who has priority now.
 * A yes/no question (buttons.question) is shown in the middle of the table instead; no backdrop, so the cards stay
 * readable. During the mulligan (buttons.mulligan: keep the hand? which cards go to the bottom?) the box fills the
 * table and holds the hand (handView) between Forge's text and the buttons.
 * While you declare attackers (buttons.attack) the buttons say what they do instead of Forge's "OK" / "Alpha Strike",
 * and OK while you declare blockers (buttons.block).
 */
export function PromptBar({
  prompt,
  buttons,
  tip = null,
  canTip = false,
  phase = null,
  hasPriority = false,
  attackers = 0,
  blockers = 0,
  handView = null,
  onAction,
}: {
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  /** The tip the player asked for, shown below Forge's text. */
  tip?: TipState | null;
  /** A tip can be asked for now. */
  canTip?: boolean;
  phase?: string | null;
  /** Whether you have priority now (GameState). */
  hasPriority?: boolean;
  /** How many creatures attack so far. */
  attackers?: number;
  /** How many creatures block so far. */
  blockers?: number;
  /** Your hand, large; shown in the question box during the mulligan. */
  handView?: ReactNode;
  onAction: (action: ClientAction) => void;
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

  const mulligan = (buttons?.mulligan ?? null) !== null && handView !== null;
  const question = buttons?.question === true || mulligan;
  const priority = prompt?.priority === true;
  const text = priority ? (
    t(hasPriority ? "prompt.priority" : "prompt.waiting")
  ) : prompt && prompt.text !== "" ? (
    <ManaText text={prompt.text} />
  ) : (
    t("prompt.waiting")
  );
  const attack = buttons?.attack === true;
  const block = buttons?.block === true;
  const okLabel = attack
    ? attackers > 0
      ? t("attack.confirm", { n: attackers })
      : t("attack.none")
    : block
      ? blockers > 0
        ? t("block.confirm", { n: blockers })
        : t("block.none")
      : (buttons?.okLabel ?? t("prompt.ok"));
  const cancelLabel = attack
    ? t(attackers > 0 ? "attack.callBack" : "attack.all")
    : (buttons?.cancelLabel ?? t("prompt.cancel"));
  // Forge passes only for a priority prompt, the gateway also ends an attack or block declaration without any, and while
  // Forge waits for somebody else (no button on) it counts for later. At any other question a click would do nothing.
  const waiting = !buttons || (!buttons.okEnabled && !buttons.cancelEnabled);
  const canPassTurn = waiting || priority || (attack && attackers === 0) || (block && blockers === 0);
  const answers = buttons && (
    <>
      <button
        ref={okRef}
        type="button"
        className="button button--primary"
        disabled={!buttons.okEnabled}
        onClick={clickOk}
      >
        {okLabel}
      </button>
      <button
        ref={cancelRef}
        type="button"
        className="button"
        disabled={!buttons.cancelEnabled}
        onClick={() => onAction({ kind: "cancel" })}
      >
        {cancelLabel}
      </button>
    </>
  );

  return (
    <>
      <div className="prompt-bar" role="region" aria-label="prompt">
        <p className="prompt-bar__text" aria-live="polite" title={priority && hasPriority ? prompt.text : undefined}>
          {question ? t("prompt.question") : text}
        </p>
        {tip && (
          <p className="prompt-bar__tip" role="status">
            <ManaText text={tipText(t, tip, phase)} />
          </p>
        )}
        <div className="prompt-bar__buttons">{!question && answers}</div>
        <div className="prompt-bar__extra">
          <button
            type="button"
            className="button"
            title={t("tip.hint")}
            disabled={!canTip || tip !== null}
            onClick={() => onAction({ kind: "askTip" })}
          >
            {t("tip.ask")}
          </button>
          <button
            type="button"
            className="button"
            title={t("actions.passTurnHint")}
            disabled={!canPassTurn}
            onClick={() => onAction({ kind: "passUntilEndOfTurn" })}
          >
            {t("actions.passTurn")}
          </button>
        </div>
      </div>
      {question && (
        <div
          className={`prompt-question ${mulligan ? "prompt-question--mulligan" : ""}`}
          role="dialog"
          aria-labelledby="prompt-question-text"
        >
          <p id="prompt-question-text" className="prompt-question__text">
            {text}
          </p>
          {/* The card the question is about, when it is not on the table: e.g. the card an explore revealed. */}
          {prompt?.shownCard && !mulligan && (
            <div className="prompt-question__card">
              <Card card={prompt.shownCard} />
            </div>
          )}
          {mulligan && handView}
          <div className="prompt-question__buttons">{answers}</div>
        </div>
      )}
    </>
  );
}

/** The tip as a sentence. Forge's AI often keeps creatures for the second main phase, so a pass in the first says so. */
function tipText(t: Translator, tip: TipState, phase: string | null): string {
  if (tip.kind === "none") return t("tip.none");
  if (tip.kind === "pass") return t(phase === "MAIN1" ? "tip.passMain1" : "tip.pass");
  const name = tip.cardName ?? "";
  if (tip.kind === "land") return t("tip.land", { name });
  if (tip.kind === "spell") return t("tip.spell", { name });
  return t("tip.ability", { name, text: (tip.ability ?? "").trim() });
}
