import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { CardFlip } from "./CardFlip.tsx";
import { renderIn } from "../test/render.tsx";

afterEach(cleanup);

const flip = { id: 1, cardId: 150, cardName: "Chaos Orb", timesFlipped: 1, hitNames: [] };

describe("CardFlip (phase 056)", () => {
  it("says when the card did not turn over, so it has no effect", () => {
    renderIn(<CardFlip flip={{ ...flip, timesFlipped: 0 }} />);
    expect(screen.getByText("Chaos Orb didn't turn over: no effect")).toBeDefined();
    expect(document.querySelector(".card-flip__card--turns")).toBeNull();
  });

  it("says when it turned over but landed on no card", () => {
    renderIn(<CardFlip flip={flip} />);
    expect(screen.getByText("Chaos Orb turned over 1× and landed on no card")).toBeDefined();
    expect(document.querySelector(".card-flip__card--turns")).not.toBeNull();
  });
});
