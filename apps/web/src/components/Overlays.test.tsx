import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { MatchInfo } from "@forge-table/protocol";
import { GameOverDialog, Notices } from "./Overlays.tsx";
import { renderIn } from "../test/render.tsx";

afterEach(cleanup);

const running: MatchInfo = {
  game: 1,
  bestOf: 3,
  scores: [
    { name: "Alex", wins: 0 },
    { name: "Sam", wins: 1 },
  ],
  over: false,
  winner: null,
};

describe("Notices", () => {
  it("tells you that another player took a tip", () => {
    renderIn(
      <Notices
        notices={[{ id: 1, level: "info", source: "client", title: null, text: "Sam", code: "tip_taken" }]}
        onDismiss={() => {}}
      />,
    );
    expect(screen.getByText("Sam took a tip.")).toBeDefined();
  });

  it("Forge's message: no card id in the title, mana as symbols", () => {
    renderIn(
      <Notices
        notices={[
          {
            id: 1,
            level: "info",
            source: "forge",
            title: "Culling Ritual (122)",
            text: "AI picked {B}{B}",
            code: null,
          },
        ]}
        onDismiss={() => {}}
      />,
    );
    expect(document.querySelector(".notice__title")?.textContent).toBe("Culling Ritual");
    expect(document.querySelectorAll(".notice__text .mana-symbol")).toHaveLength(2);
  });
});

describe("Board limit", () => {
  const board = { kind: "permanents" as const, playerName: "Sam", count: 269, limit: 500 };

  it("the warning names the player and stays until closed", () => {
    vi.useFakeTimers();
    try {
      const onDismiss = vi.fn();
      renderIn(
        <Notices
          notices={[{ id: 1, level: "warning", source: "client", title: null, text: "", code: "board_large", board }]}
          onDismiss={onDismiss}
        />,
      );
      expect(screen.getByRole("status").textContent).toContain("Sam's board is getting very large");
      vi.advanceTimersByTime(60_000);
      expect(onDismiss).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("the end of the game says why it is a draw", () => {
    renderIn(<GameOverDialog winner={null} youName="Alex" boardLimit={board} onNewGame={() => {}} />);
    expect(screen.getByText("Draw.")).toBeDefined();
    expect(screen.getByText(/Sam had more than 500 permanents/)).toBeDefined();
  });
});

describe("GameOverDialog in a match of three games (phase 012)", () => {
  it("shows the score and offers the next game or leaving the match", () => {
    const onNextGame = vi.fn();
    const onLeave = vi.fn();
    renderIn(
      <GameOverDialog
        winner="Sam"
        youName="Alex"
        match={running}
        backToDraft
        onNewGame={onLeave}
        onNextGame={onNextGame}
      />,
    );
    expect(screen.getByRole("heading", { name: "Game 1 (best of 3)" })).toBeDefined();
    expect(screen.getByText("Sam won.")).toBeDefined();
    expect(screen.getByLabelText("Match score").textContent).toBe("Alex: 0 · Sam: 1");
    fireEvent.click(screen.getByRole("button", { name: "Next game" }));
    expect(onNextGame).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Leave match" }));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it("waits for the other player after Next game", () => {
    renderIn(
      <GameOverDialog
        winner="Sam"
        youName="Alex"
        match={running}
        nextGameSent
        onNewGame={() => {}}
        onNextGame={() => {}}
      />,
    );
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Next game" }).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Waiting for the other player …");
  });

  it("names the match winner and leads back to the draft", () => {
    const over: MatchInfo = {
      ...running,
      game: 3,
      over: true,
      winner: "Alex",
      scores: [
        { name: "Alex", wins: 2 },
        { name: "Sam", wins: 1 },
      ],
    };
    renderIn(<GameOverDialog winner="Alex" youName="Alex" match={over} backToDraft onNewGame={() => {}} />);
    expect(screen.getByText("You won the match!")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Next game" })).toBeNull();
    expect(screen.getByRole("button", { name: "Back to the draft" })).toBeDefined();
  });

  it("a match the opponent left is over", () => {
    renderIn(
      <GameOverDialog winner="Alex" youName="Alex" match={running} roomFinished backToDraft onNewGame={() => {}} />,
    );
    expect(screen.getByText("The match is over: a player left.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Next game" })).toBeNull();
  });
});
