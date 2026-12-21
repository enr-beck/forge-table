import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { CoinFlip } from "./CoinFlip.tsx";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";

afterEach(cleanup);

describe("CoinFlip", () => {
  it("names who flipped and the side the coin landed on", () => {
    renderIn(<CoinFlip flip={{ id: 1, playerId: 2, heads: false, startingToss: false }} game={fixtureState} />);
    expect(screen.getByRole("status").textContent).toContain("AI flipped a coin: Tails");
  });

  it("says so when you won the toss for who goes first", () => {
    renderIn(<CoinFlip flip={{ id: 1, playerId: 1, heads: true, startingToss: true }} game={fixtureState} />, "de");
    expect(screen.getByRole("status").textContent).toContain("Du hast den Münzwurf gewonnen");
  });
});
