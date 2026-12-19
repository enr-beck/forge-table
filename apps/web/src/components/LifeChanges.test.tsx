import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { GameTable } from "./GameTable.tsx";
import { LIFE_CHANGE_MS, LifeChanges } from "./LifeChanges.tsx";
import { fixtureState } from "../test/fixtures.ts";
import { LocaleProvider } from "../i18n/I18nContext.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

const shown = (root: Element) =>
  [...root.querySelectorAll(".life-change")].map((e) => [
    e.textContent,
    e.classList.contains("life-change--loss") ? "loss" : "gain",
  ]);

describe("LifeChanges", () => {
  it("shows nothing at first, then each loss and gain, and removes it again", () => {
    const { container, rerender } = render(<LifeChanges life={20} />);
    expect(shown(container)).toEqual([]);
    rerender(<LifeChanges life={17} />);
    expect(shown(container)).toEqual([["-3", "loss"]]);
    act(() => {
      vi.advanceTimersByTime(LIFE_CHANGE_MS / 2);
    });
    rerender(<LifeChanges life={19} />);
    expect(shown(container)).toEqual([
      ["-3", "loss"],
      ["+2", "gain"],
    ]);
    act(() => {
      vi.advanceTimersByTime(LIFE_CHANGE_MS / 2);
    });
    expect(shown(container)).toEqual([["+2", "gain"]]);
    act(() => {
      vi.advanceTimersByTime(LIFE_CHANGE_MS / 2);
    });
    expect(shown(container)).toEqual([]);
  });

  it("appears at the player whose life changed, for you and the opponent", () => {
    const table = (you: number, opponent: number) => (
      <LocaleProvider value="en">
        <GameTable
          game={{
            ...fixtureState,
            players: fixtureState.players.map((p) => ({
              ...p,
              life: p.life + (p.id === fixtureState.youId ? you : opponent),
            })),
          }}
          prompt={null}
          buttons={null}
          onAction={() => {}}
          onConcede={() => {}}
        />
      </LocaleProvider>
    );
    const { container, rerender } = render(table(0, 0));
    rerender(table(-2, 4));
    expect(shown(container.querySelector(".player-area--you")!)).toEqual([["-2", "loss"]]);
    expect(shown(container.querySelector(".player-area--opponent")!)).toEqual([["+4", "gain"]]);
  });
});
