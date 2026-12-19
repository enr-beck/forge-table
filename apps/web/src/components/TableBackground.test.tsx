import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { GameTable } from "./GameTable.tsx";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function scenes(side: string, backgrounds?: boolean) {
  const { container } = renderIn(
    <GameTable
      game={fixtureState}
      prompt={null}
      buttons={null}
      onAction={() => {}}
      onConcede={() => {}}
      {...(backgrounds === undefined ? {} : { backgrounds })}
    />,
  );
  return [...container.querySelectorAll(`.table-bg--${side} .scene`)].map((s) => s.classList[1]);
}

describe("TableBackground", () => {
  it("shows a landscape per colour the gateway sent, for each half", () => {
    expect(scenes("you")).toEqual(["scene--u", "scene--r"]);
    cleanup();
    expect(scenes("opponent")).toEqual(["scene--g"]);
  });

  it("shows none when switched off", () => {
    expect(scenes("you", false)).toEqual([]);
  });
});
