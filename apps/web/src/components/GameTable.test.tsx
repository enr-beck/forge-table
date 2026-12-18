import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import { fixture, fixtureState } from "../test/fixtures.ts";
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

  it("badges sit in their own strip after the card face, only when there are any", () => {
    const { view } = setup();
    const bears = screen.getByRole("button", { name: "Grizzly Bears" });
    const strip = bears.querySelector(".card__overlays");
    expect(strip).not.toBeNull();
    expect(bears.querySelector(".card__face")?.contains(strip)).toBe(false);
    expect(bears.lastElementChild).toBe(strip);
    const plain = [...view.container.querySelectorAll(".card")].find(
      (c) => !c.classList.contains("card--tapped") && c.querySelector(".badge") === null,
    );
    expect(plain).toBeDefined();
    expect(plain?.querySelector(".card__overlays")).toBeNull();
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

describe("GameTable with Forge's selection and combat", () => {
  const { type: _type, ...selection } = fixture("selection");

  function setupWithSelection() {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const view = renderIn(
      <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={onAction} onConcede={() => {}} />,
    );
    return { onAction, view };
  }

  it("marks the cards, players and stack items Forge reported", () => {
    const { view } = setupWithSelection();
    const mark = (ref: string) => view.container.querySelector(`[data-ref="${ref}"]`)?.getAttribute("data-mark") ?? null;
    expect(mark("card:203")).toBe("selectable");
    expect(mark("card:101")).toBe("chosen");
    expect(mark("player:2")).toBe("selectable");
    expect(mark("player:1")).toBeNull();
    expect(mark("stack:302")).toBe("selectable");
    expect(mark("stack:301")).toBeNull();
    expect(screen.getByRole("button", { name: "Grizzly Bears" }).classList.contains("card--mark-selectable")).toBe(true);
  });

  it("a stack item offered as a target sends selectStackItem, others select their source card", () => {
    const { onAction } = setupWithSelection();
    fireEvent.click(screen.getByText("Counterspell - counter target spell"));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectStackItem", stackId: 302 });
    fireEvent.click(screen.getByText("Lightning Bolt - deals 3 damage to Grizzly Bears"));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 101 });
  });

  it("shows the blocker from the combat view", () => {
    setupWithSelection();
    const bears = screen.getByRole("button", { name: "Grizzly Bears" });
    expect(bears.classList.contains("card--blocking")).toBe(true);
    expect(within(bears).getByText("Blocking")).toBeDefined();
  });

  it("draws an arrow for every pair of elements on screen", () => {
    // jsdom has no layout: give every element with data-ref its own spot.
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const ref = this.getAttribute("data-ref");
      const n = ref === null ? 0 : [...ref].reduce((a, c) => a + c.charCodeAt(0), 0);
      return { left: n, top: n * 2, width: 40, height: 60, right: n + 40, bottom: n * 2 + 60, x: n, y: n * 2, toJSON: () => ({}) };
    });
    try {
      const { view } = setupWithSelection();
      const paths = (kind: string) => view.container.querySelectorAll(`path.arrow--${kind}`).length;
      // stack 301 -> card 203 and stack 302 -> stack 301; card 120 is not on the table, so no combat arrows
      expect(paths("target")).toBe(2);
      expect(paths("attack")).toBe(0);
      expect(paths("block")).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("GameTable drag & drop", () => {
  const playable = { cardIds: [], min: 0, max: 0, targets: [], chosen: [], actionableIds: [101], autoTapIds: [] };

  function setupDrag(selection: typeof playable | null) {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const view = renderIn(
      <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={onAction} onConcede={() => {}} />,
    );
    const battlefields = view.container.querySelectorAll(".player-area--you .battlefield");
    const bolt = view.container.querySelector('.player-area--you .hand [data-card-id="101"]');
    return { onAction, view, bolt: bolt!, battlefield: battlefields[0]! };
  }

  // jsdom has no DataTransfer: a minimal stand-in.
  const dataTransfer = () => ({ setData: () => {}, getData: () => "", dropEffect: "none", effectAllowed: "all" });

  it("an actionable hand card dropped on your battlefield sends selectCard", () => {
    const { onAction, bolt, battlefield } = setupDrag(playable);
    expect(bolt.getAttribute("draggable")).toBe("true");
    const dt = dataTransfer();
    fireEvent.dragStart(bolt, { dataTransfer: dt });
    expect(battlefield.classList.contains("battlefield--drop-target")).toBe(true);
    fireEvent.dragOver(battlefield, { dataTransfer: dt });
    expect(battlefield.classList.contains("battlefield--drop-hover")).toBe(true);
    fireEvent.drop(battlefield, { dataTransfer: dt });
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "selectCard", cardId: 101 });
    expect(battlefield.classList.contains("battlefield--drop-target")).toBe(false);
  });

  it("a drag that ends elsewhere sends nothing", () => {
    const { onAction, bolt, battlefield } = setupDrag(playable);
    fireEvent.dragStart(bolt, { dataTransfer: dataTransfer() });
    fireEvent.dragEnd(bolt);
    expect(onAction).not.toHaveBeenCalled();
    expect(battlefield.classList.contains("battlefield--drop-target")).toBe(false);
  });

  it("cards Forge does not mark actionable are not draggable, the opponent's battlefield is no drop zone", () => {
    const { onAction, view, bolt } = setupDrag(null);
    expect(bolt.hasAttribute("draggable")).toBe(false);
    expect(view.container.querySelectorAll('[draggable="true"]')).toHaveLength(0);
    const opponentField = view.container.querySelector(".player-area--opponent .battlefield")!;
    fireEvent.drop(opponentField, { dataTransfer: dataTransfer() });
    expect(onAction).not.toHaveBeenCalled();
  });
});
