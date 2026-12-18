import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";

afterEach(cleanup);

function setup() {
  const onAction = vi.fn<(a: ClientAction) => void>();
  const view = renderIn(
    <GameTable game={fixtureState} prompt={{ text: "Play a spell", cardId: 203 }} buttons={null} onAction={onAction} onConcede={() => {}} />,
  );
  return { onAction, view };
}

describe("GameTable from the state fixture", () => {
  it("the hidden opponent card shows no name, only a card back", () => {
    const { view } = setup();
    const hidden = view.container.querySelector('[data-card-id="202"]');
    expect(hidden).not.toBeNull();
    expect(hidden?.classList.contains("card--back")).toBe(true);
    expect(hidden?.querySelector(".card__name")).toBeNull();
    expect(hidden?.getAttribute("aria-label")).toBe("Hidden card");
    // the hidden hand card is not clickable (rendered as a div, not a button)
    expect(hidden?.tagName).toBe("DIV");
  });

  it("shows players, turn, phase, stack and card details", () => {
    setup();
    expect(screen.getByText("Turn 3")).toBeDefined();
    expect(screen.getByText("Main phase 1")).toBeDefined();
    expect(screen.getByText("Lightning Bolt - deals 3 damage to Grizzly Bears")).toBeDefined();
    const bears = screen.getByRole("button", { name: "Grizzly Bears" });
    expect(bears.classList.contains("card--tapped")).toBe(true);
    expect(bears.classList.contains("card--highlighted")).toBe(true);
    expect(within(bears).getByText("1 damage")).toBeDefined();
    expect(within(bears).getByText("P1P1 ×1")).toBeDefined();
    expect(within(bears).getByText("Summoning sick")).toBeDefined();
    expect(within(bears).getByText("2/2")).toBeDefined();
  });

  it("clicks on battlefield, hand, stack and players send selections", () => {
    const { onAction } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Grizzly Bears" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 203 });
    fireEvent.click(screen.getByRole("button", { name: "Lightning Bolt" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 101 });
    fireEvent.click(screen.getByRole("button", { name: /Lightning Bolt - deals 3/ }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 101 });
    fireEvent.click(screen.getByRole("button", { name: "Select player AI" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectPlayer", playerId: 2 });
  });

  it("own mana pool sends useMana", () => {
    const { onAction } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Use red mana: 1" }));
    expect(onAction).toHaveBeenCalledWith({ kind: "useMana", color: "R" });
  });

  it("graveyard and exile are expandable counters", () => {
    setup();
    const toggles = screen.getAllByRole("button", { name: /Graveyard 0/ });
    expect(toggles).toHaveLength(2);
    fireEvent.click(toggles[0]!);
    expect(screen.getByText("empty")).toBeDefined();
  });
});
