import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { SeasonContext, type Season } from "../game/season.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { GameTable } from "./GameTable.tsx";

afterEach(cleanup);

function table(season: Season | null) {
  const { container } = renderIn(
    <SeasonContext value={season}>
      <GameTable game={fixtureState} prompt={null} buttons={null} onAction={() => {}} />
    </SeasonContext>,
  );
  return (selector: string) => container.querySelectorAll(selector).length;
}

describe("seasonal look at the table", () => {
  it("shows nothing outside the season", () => {
    const count = table(null);
    expect(count(".season") + count(".season-hat") + count(".scene__snow")).toBe(0);
  });

  it("lets snow fall on both halves in winter, without anything of Christmas", () => {
    const count = table("winter");
    expect(count(".snowfall")).toBe(2);
    expect(count(".garland") + count(".season-hat") + count(".fireworks")).toBe(0);
  });

  it("adds a garland at the top and a hat for you alone over Christmas", () => {
    const count = table("christmas");
    expect(count(".garland")).toBe(1);
    expect(count(".season-hat")).toBe(1);
    expect(count(".player-area--you .season-hat")).toBe(1);
  });

  it("shows fireworks at the turn of the year", () => {
    const count = table("newyear");
    expect(count(".fireworks")).toBe(2);
    expect(count(".garland")).toBe(0);
  });
});
