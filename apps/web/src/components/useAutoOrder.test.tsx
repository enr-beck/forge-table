import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import type { ClientMessage, OrderRequest } from "@forge-table/protocol";
import type { OpenRequest } from "../game/reducer.ts";
import { answersOrderItself, useAutoOrder } from "./useAutoOrder.ts";

afterEach(cleanup);

const triggers: OrderRequest = {
  kind: "order",
  title: "Select order for simultaneous abilities",
  text: "Resolve first",
  min: 3,
  max: 3,
  items: [
    { label: "Soul Warden: you gain 1 life", ref: { kind: "card", id: 1 }, mana: null },
    { label: "Essence Warden: you gain 1 life", ref: { kind: "card", id: 2 }, mana: null },
    { label: "Impact Tremors: 1 damage", ref: { kind: "card", id: 3 }, mana: null },
  ],
  shownCards: [],
  simultaneousAbilities: true,
};
const open = (request: OrderRequest, extra: Partial<OpenRequest> = {}): OpenRequest => ({
  requestId: 9,
  request,
  submitted: false,
  error: null,
  ...extra,
});

function run(orderTriggers: boolean, request: OpenRequest | null) {
  const onSend = vi.fn<(m: ClientMessage) => void>();
  const view = renderHook(({ o }: { o: OpenRequest | null }) => useAutoOrder(orderTriggers, o, onSend), {
    initialProps: { o: request },
  });
  return { onSend, view };
}

describe("setting: order simultaneous triggers", () => {
  it("off: answers the trigger order once, in Forge's order", () => {
    const { onSend, view } = run(false, open(triggers));
    expect(onSend).toHaveBeenCalledExactlyOnceWith({
      type: "reply",
      requestId: 9,
      value: { kind: "indices", indices: [0, 1, 2] },
    });
    view.rerender({ o: open(triggers, { submitted: true }) });
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(answersOrderItself(false, open(triggers))).toBe(true);
  });

  it("on (default): the player is asked", () => {
    const { onSend } = run(true, open(triggers));
    expect(onSend).not.toHaveBeenCalled();
    expect(answersOrderItself(true, open(triggers))).toBe(false);
  });

  it("off: other order questions and a refused answer are still asked", () => {
    const library = { ...triggers, simultaneousAbilities: false };
    const { onSend } = run(false, open(library));
    expect(onSend).not.toHaveBeenCalled();
    expect(answersOrderItself(false, open(triggers, { error: "invalid" }))).toBe(false);
  });
});
