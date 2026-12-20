import { useEffect, useEffectEvent } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { OpenRequest } from "../game/reducer.ts";

/**
 * Whether an open request is the order of your abilities that triggered at the same time (Forge's
 * orderSimultaneousSa), and the setting "Order simultaneous triggers" is off: then the client answers it. If the
 * gateway refused that answer (error), the dialog asks after all.
 */
export function answersOrderItself(orderTriggers: boolean, open: OpenRequest | null): boolean {
  return (
    !orderTriggers &&
    open !== null &&
    open.error === null &&
    open.request.kind === "order" &&
    open.request.simultaneousAbilities
  );
}

/**
 * Setting "Order simultaneous triggers" off: answers Forge's question about the order of your simultaneous
 * triggers with the order Forge gives, so they go on the stack as Forge lists them. Every other order question
 * (cards on the library, damage order) is still asked.
 */
export function useAutoOrder(
  orderTriggers: boolean,
  open: OpenRequest | null,
  onSend: (message: ClientMessage) => void,
) {
  const send = useEffectEvent(onSend);
  const due = answersOrderItself(orderTriggers, open) && open?.submitted === false;
  const requestId = open?.requestId ?? null;
  const count = open?.request.kind === "order" ? open.request.items.length : 0;
  useEffect(() => {
    if (!due || requestId === null) return;
    send({ type: "reply", requestId, value: { kind: "indices", indices: [...Array(count).keys()] } });
  }, [due, requestId, count]);
}
