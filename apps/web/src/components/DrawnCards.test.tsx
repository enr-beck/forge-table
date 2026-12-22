import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import type { GameState } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import { DRAW_IN_MS, DRAW_OUT_MS, DRAW_STAGGER_MS, OPPONENT_DRAW_MS, type DrawnPlace } from "../game/drawnCards.ts";
import { DRAWN_MS } from "../game/timings.ts";
import { fixtureState } from "../test/fixtures.ts";
import { LocaleProvider } from "../i18n/I18nContext.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset["motion"];
  vi.useRealTimers();
});

/** The fixture after you drew cards with these ids and the opponent drew `theirs` cards. */
function after(ids: number[], theirs = 0): GameState {
  const [you, opponent] = [fixtureState.players[0]!, fixtureState.players[1]!];
  const drawn = ids.map((id) => ({ ...you.hand[0]!, id, name: `Card ${id}` }));
  return {
    ...fixtureState,
    players: [
      { ...you, librarySize: you.librarySize - ids.length, hand: [...you.hand, ...drawn] },
      { ...opponent, librarySize: opponent.librarySize - theirs, handSize: opponent.handSize + theirs },
    ],
  };
}

const table = (game: GameState, place: DrawnPlace = "center", mulligan = false) => (
  <LocaleProvider value="en">
    <GameTable
      game={game}
      prompt={null}
      buttons={
        mulligan
          ? {
              okLabel: "Keep",
              cancelLabel: "Mulligan",
              okEnabled: true,
              cancelEnabled: true,
              focusOk: true,
              autoEndMain: false,
              question: false,
              block: false,
              autoPay: false,
              autoPass: false,
              attack: false,
              mulligan: "keep",
            }
          : null
      }
      drawnPlace={place}
      onAction={() => {}}
    />
  </LocaleProvider>
);
const flying = (root: Element) =>
  [...root.querySelectorAll(".drawn-card")].map((e) => Number(e.getAttribute("data-drawn-id")));
const arriving = (root: Element) =>
  [...root.querySelectorAll(".hand .card--arriving")].map((e) => Number(e.getAttribute("data-card-id")));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("DrawnCards", () => {
  it("shows a drawn card large, then it is in the hand", () => {
    const { container, rerender } = render(table(fixtureState));
    expect(flying(container)).toEqual([]);
    rerender(table(after([901])));
    expect(flying(container)).toEqual([901]);
    expect(container.querySelector(".drawn-cards--center")?.textContent).toContain("Card 901");
    expect(arriving(container)).toEqual([901]);
    wait(DRAW_IN_MS + DRAWN_MS + DRAW_OUT_MS);
    expect(flying(container)).toEqual([]);
    expect(arriving(container)).toEqual([]);
  });

  it("cards drawn meanwhile follow together, invisible in the hand until then", () => {
    const { container, rerender } = render(table(fixtureState));
    rerender(table(after([901])));
    rerender(table(after([901, 902])));
    rerender(table(after([901, 902, 903])));
    expect(flying(container)).toEqual([901]);
    expect(arriving(container)).toEqual([901, 902, 903]);
    wait(DRAW_IN_MS + DRAWN_MS + DRAW_OUT_MS);
    expect(flying(container)).toEqual([902, 903]);
    wait(DRAW_IN_MS + DRAW_STAGGER_MS + DRAWN_MS + DRAW_OUT_MS);
    expect(arriving(container)).toEqual([]);
  });

  it("a card that leaves the hand on the way is gone at once", () => {
    const { container, rerender } = render(table(fixtureState));
    rerender(table(after([901])));
    rerender(
      table({ ...after([901]), players: [{ ...after([901]).players[0]!, hand: [] }, fixtureState.players[1]!] }),
    );
    expect(flying(container)).toEqual([]);
  });

  it("goes to the right edge, or nothing flies: setting off, animations reduced, mulligan", () => {
    const edge = render(table(fixtureState, "edge"));
    edge.rerender(table(after([901]), "edge"));
    expect(edge.container.querySelector(".drawn-cards--edge")).not.toBeNull();
    const nothing = (place: DrawnPlace, mulligan = false) => {
      const { container, rerender } = render(table(fixtureState, place, mulligan));
      rerender(table(after([901], 1), place, mulligan));
      expect(flying(container)).toEqual([]);
      expect(arriving(container)).toEqual([]);
      expect(container.querySelector(".opponent-draw")).toBeNull();
    };
    nothing("off");
    nothing("center", true);
    document.documentElement.dataset["motion"] = "reduced";
    nothing("center");
  });
});

describe("OpponentDraws", () => {
  it("one card back per card, gone after the flight", () => {
    const { container, rerender } = render(table(fixtureState));
    rerender(table(after([], 2)));
    const backs = container.querySelectorAll(".opponent-draw");
    expect(backs).toHaveLength(2);
    expect([...backs].map((b) => b.textContent)).toEqual(["", ""]);
    expect(flying(container)).toEqual([]);
    wait(OPPONENT_DRAW_MS + DRAW_STAGGER_MS);
    expect(container.querySelector(".opponent-draw")).toBeNull();
  });
});
