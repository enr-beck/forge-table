import type { CardState, ChoiceOption, ClientMessage, ReplyValue, RequestPayload } from "@forge-table/protocol";
import { useLayoutEffect, useState } from "react";
import type { OpenRequest } from "../../game/reducer.ts";
import { useT, type Translator } from "../../i18n/I18nContext.tsx";
import { useCardNames } from "../CardNames.tsx";
import { Card } from "../Card.tsx";
import { ManaText } from "../ManaCost.tsx";
import { manaSymbolClass } from "../../game/display.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { ChooseDialog } from "./ChooseDialog.tsx";
import { InputDialog } from "./InputDialog.tsx";
import { OrderDialog } from "./OrderDialog.tsx";
import { ArrangeDialog } from "./ArrangeDialog.tsx";
import { DistributeDialog } from "./DistributeDialog.tsx";
import { SideboardDialog } from "./SideboardDialog.tsx";
import { CardChoiceMenu, cardElement } from "./CardChoiceMenu.tsx";
import { useDraggablePanel } from "../useDraggablePanel.ts";

export interface DialogProps<R> {
  readonly request: R;
  readonly cards: ReadonlyMap<number, CardState>;
  readonly onReply: (value: ReplyValue) => void;
}

/** Modal for an open Forge request. The reply is sent as-is; Forge/the gateway decide whether it is valid. */
export function RequestDialog({
  open,
  cards,
  onSend,
}: {
  open: OpenRequest;
  cards: ReadonlyMap<number, CardState>;
  onSend: (message: ClientMessage) => void;
}) {
  const t = useT();
  const names = useCardNames();
  const { request, requestId } = open;
  const onReply = (value: ReplyValue) => onSend({ type: "reply", requestId, value });
  // Cards Forge shows only for this choice (a card revealed from a library) are not in the state: add them, so the
  // options show the card with its preview like any other.
  const common = { cards: withShownCards(cards, request), onReply };
  // "Which ability of this card?" → menu at the card, if the card is on screen; otherwise the modal.
  // The card is looked up after React has written the table to the DOM (layout effect, before paint);
  // until then (undefined) nothing is drawn, so the modal never flashes up.
  const sourceId = request.kind === "choose" && request.max === 1 ? request.sourceId : null;
  const [anchor, setAnchor] = useState<{ requestId: number; element: Element | null } | undefined>(undefined);
  // All of Forge's questions share one place (phase 064): the next one opens where the last one was left. Moved away
  // from the middle, the board behind it is no longer dimmed, so you can look at it while you decide.
  const panel = useDraggablePanel("question");
  useLayoutEffect(() => {
    setAnchor({ requestId, element: sourceId === null ? null : cardElement(sourceId) });
  }, [requestId, sourceId]);
  if (sourceId !== null && anchor?.requestId !== requestId) return null;
  if (request.kind === "choose" && anchor?.element) {
    return <CardChoiceMenu key={requestId} request={request} anchor={anchor.element} error={open.error} {...common} />;
  }
  return (
    <div className={`modal-backdrop${panel.moved ? " modal-backdrop--clear" : ""}`}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`request-${requestId}-title`}
        {...panel.panelProps}
      >
        <h2
          id={`request-${requestId}-title`}
          className="modal__title panel-handle"
          title={t("panel.moveHint")}
          {...panel.handleProps}
        >
          {request.title !== null ? names.inText(request.title) : defaultTitle(request, t)}
        </h2>
        {/* Forge's text for the sideboard question is only the player's name. */}
        {request.text !== "" && request.kind !== "sideboard" && (
          <p className="modal__text">{names.inText(request.text)}</p>
        )}
        {open.error !== null && (
          <p className="modal__error" role="alert">
            {t("dialog.invalid", { text: open.error })}
          </p>
        )}
        {/* key: a new request starts with fresh inputs */}
        {request.kind === "confirm" && <ConfirmDialog key={requestId} request={request} {...common} />}
        {request.kind === "choose" && <ChooseDialog key={requestId} request={request} {...common} />}
        {request.kind === "input" && <InputDialog key={requestId} request={request} {...common} />}
        {request.kind === "order" && <OrderDialog key={requestId} request={request} {...common} />}
        {request.kind === "arrange" && <ArrangeDialog key={requestId} request={request} onReply={onReply} />}
        {request.kind === "distribute" && <DistributeDialog key={requestId} request={request} {...common} />}
        {request.kind === "sideboard" && <SideboardDialog key={requestId} request={request} {...common} />}
      </div>
    </div>
  );
}

/** Label of an option: Forge's text, the card's name, or "hidden card". */
/** The state's cards plus the request's `shownCards` (choose and order only). */
/** The heading when Forge gives none: a list that is only shown (max 0) is information, not a decision. */
function defaultTitle(request: RequestPayload, t: Translator): string {
  if (request.kind === "sideboard") return t("dialog.sideboard.title");
  if (request.kind === "choose" && request.max === 0) return t("dialog.reveal.title");
  return t("dialog.defaultTitle");
}

export function withShownCards(
  cards: ReadonlyMap<number, CardState>,
  request: RequestPayload,
): ReadonlyMap<number, CardState> {
  const shown = request.kind === "choose" || request.kind === "order" ? request.shownCards : [];
  if (shown.length === 0) return cards;
  const merged = new Map(cards);
  for (const card of shown) merged.set(card.id, card);
  return merged;
}

/** cardName: the option is one of a list of card names, not a word that happens to be one ("Forest" as a land type). */
export function OptionLabel({
  option,
  cards,
  cardName = false,
}: {
  option: ChoiceOption;
  cards: ReadonlyMap<number, CardState>;
  cardName?: boolean;
}) {
  const t = useT();
  const names = useCardNames();
  // Forge's labels carry costs like "Warp {W}" or "Cycling {R}": drawn as mana symbols, as in card texts.
  if (option.label !== null) return <ManaText text={cardName ? names.of(option.label) : option.label} />;
  const card = option.ref?.kind === "card" ? cards.get(option.ref.id) : undefined;
  return <>{card?.name ? names.of(card.name) : t("dialog.hiddenOption")}</>;
}

/** Small card preview for an option that refers to a card in the current state. */
export function OptionPreview({ option, cards }: { option: ChoiceOption; cards: ReadonlyMap<number, CardState> }) {
  // A colour or basic land type (phase 056): its mana symbol, as the gateway took it from Forge's types.
  if (option.mana !== null) {
    return (
      <span className={`mana-symbol mana-symbol--${manaSymbolClass(option.mana)} option__mana`} aria-hidden="true">
        {option.mana}
      </span>
    );
  }
  const card = option.ref?.kind === "card" ? cards.get(option.ref.id) : undefined;
  return card && !card.hidden ? <Card card={card} compact /> : null;
}
