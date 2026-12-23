import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ClientAction, GameState } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import { NOTICE_MS } from "../game/timings.ts";
import { blockState, fixture, fixtureState, fourPlayerState, serverMessages } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import type { ButtonsState, CoinFlipState, SelectionState } from "../game/reducer.ts";
import { COIN_FLIP_MS } from "./CoinFlip.tsx";
import { DICE_ROLL_MS } from "./DiceRoll.tsx";
import { CARD_FLIP_MS } from "./CardFlip.tsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function setup(game: Partial<typeof fixtureState> = {}) {
  const onAction = vi.fn<(a: ClientAction) => void>();
  const view = renderIn(
    <GameTable
      game={{ ...fixtureState, ...game }}
      prompt={{ text: "Play a spell", cardId: 203, priority: false, shownCard: null, canRemember: false }}
      buttons={null}
      onAction={onAction}
    />,
  );
  return { onAction, view };
}

/** The text of a stack item; its card names are elements of their own. */
const stackText = (text: string) =>
  screen.getByText((_, el) => el?.classList.contains("stack__text") === true && el.textContent === text);

describe("GameTable for a spectator (phase 051)", () => {
  it("seats the first player below with the hand face down, and has no prompt box", () => {
    const [first, second] = fixtureState.players;
    const { view } = setup({ youId: null, players: [{ ...first!, hand: [] }, second!] });
    const lower = view.container.querySelector(".player-area--you")!;
    expect(lower.getAttribute("aria-label")).toBe(first!.name);
    expect(lower.querySelector(".hand:not(.hand--others)")).toBeNull();
    expect(lower.querySelector(".hand--others")).not.toBeNull();
    expect(within(lower as HTMLElement).getAllByText("Hand").length).toBeGreaterThan(0);
    expect(view.container.querySelector(".player-area--opponent")?.getAttribute("aria-label")).toBe(second!.name);
    expect(view.container.querySelector(".prompt-bar")).toBeNull();
  });
});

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

  it("shows an emblem with your permanents, not in the command zone pile (phase 046)", () => {
    const { view } = setup();
    const yours = view.container.querySelector(".player-area--you")!;
    const emblem = yours.querySelector('.battlefield [data-card-id="140"]');
    expect(emblem).not.toBeNull();
    expect(emblem?.textContent).toContain("Whenever you gain life, target opponent loses that much life.");
    expect(within(yours as HTMLElement).queryByRole("button", { name: /^Command zone/ })).toBeNull();
  });

  it("shows the avatars of Momir Basic open on the battlefield too (phase 073)", () => {
    const { view } = setup({
      players: fixtureState.players.map((p) => ({
        ...p,
        command: p.command.map((c) => ({ ...c, emblem: false, typeLine: "Vanguard" })),
      })),
    });
    const yours = view.container.querySelector(".player-area--you")!;
    expect(yours.querySelector('.battlefield [data-card-id="140"]')).not.toBeNull();
    expect(within(yours as HTMLElement).queryByRole("button", { name: /^Command zone/ })).toBeNull();
  });

  it("shows player counters beside life, translated where there is a name, and the game's state at the phase bar (phase 054)", () => {
    const { view } = setup();
    const yours = view.container.querySelector(".player-area--you")!;
    const stats = [...yours.querySelectorAll(".stat")].map((e) => e.textContent);
    expect(stats).toContain("Energy 3");
    expect(stats).toContain("Experience 1");
    expect([...view.container.querySelectorAll(".phase-bar__state")].map((e) => e.textContent)).toEqual([
      "☾ Night",
      "Storm 2",
    ]);
  });

  it("shows players, turn, stack and card details", () => {
    setup();
    expect(screen.getByText("Turn 3")).toBeDefined();
    expect(stackText("Lightning Bolt - deals 3 damage to Grizzly Bears")).toBeDefined();
    const bears = screen.getByRole("button", { name: "Grizzly Bears" });
    expect(bears.classList.contains("card--tapped")).toBe(true);
    expect(bears.classList.contains("card--highlighted")).toBe(true);
    expect(within(bears).getByText("1 damage")).toBeDefined();
    expect(within(bears).getByText("+1/+1 ×1")).toBeDefined();
    expect(within(bears).getByText("Summoning sick")).toBeDefined();
    expect(within(bears).getByText("2/2")).toBeDefined();
    // Commander (phase 039): casts of the AI's commander, commander damage you have taken.
    expect(screen.getByTitle("Lathril, Blade of the Elves: cast from the command zone 1×")).toBeDefined();
    expect(screen.getByTitle("4 combat damage from Lathril, Blade of the Elves")).toBeDefined();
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

  it("marks whose turn it is and who has priority separately", () => {
    const [me, opponent] = fixtureState.players;
    setup({
      players: [
        { ...me!, hasPriority: false },
        { ...opponent!, hasPriority: true },
      ],
    });
    const badge = (name: string) => screen.getByRole("button", { name: `Select player ${name}` });
    expect(badge("You").classList.contains("avatar--active")).toBe(true);
    expect(badge("You").classList.contains("avatar--priority")).toBe(false);
    expect(badge("AI").classList.contains("avatar--active")).toBe(false);
    expect(badge("AI").classList.contains("avatar--priority")).toBe(true);
    expect(badge("AI").title).toBe("AI: Has priority");
  });

  it("the stack is shown only while something is on it", () => {
    const { view } = setup();
    expect(screen.getByRole("region", { name: "Stack" })).toBeDefined();
    expect(view.container.querySelector(".table--stack-shown")).not.toBeNull();
    view.unmount();
    const empty = setup({ stack: [] });
    expect(screen.queryByRole("region", { name: "Stack" })).toBeNull();
    expect(empty.view.container.querySelector(".table--stack-shown")).toBeNull();
  });

  it("own mana pool sends useMana", () => {
    const { onAction } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Use red mana: 1" }));
    expect(onAction).toHaveBeenCalledWith({ kind: "useMana", color: "R" });
  });

  it("the opponent's face-down cards can be clicked, on the battlefield and in exile", () => {
    const opponent = fixtureState.players[1]!;
    const creature = { ...opponent.battlefield[0]!, id: 901, name: "", faceDown: true };
    const foretold = { ...opponent.hand[0]!, id: 902, zone: "exile" as const, faceDown: true };
    const { onAction } = setup({
      players: [fixtureState.players[0]!, { ...opponent, battlefield: [creature], exile: [foretold] }],
    });
    fireEvent.click(document.querySelector('[data-card-id="901"]')!);
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 901 });
    fireEvent.click(screen.getByRole("button", { name: "Exile 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Hidden card" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 902 });
  });

  it("a card a permanent holds in exile lies behind it as a copy, also from the other player's exile", () => {
    const [me, opponent] = fixtureState.players;
    const priest = { ...opponent!.battlefield[0]!, id: 910, name: "Banisher Priest", exiledCardIds: [911] };
    const exiled = { ...opponent!.battlefield[0]!, id: 911, zone: "exile" as const, name: "Hill Giant" };
    setup({
      players: [
        { ...me!, exile: [exiled] },
        { ...opponent!, battlefield: [priest] },
      ],
    });
    const copy = document.querySelector('.battlefield .exiled-under [data-card-id="911"]');
    expect(copy).not.toBeNull();
    expect(copy?.closest(".exiled-under")?.getAttribute("title")).toBe("Exiled with Banisher Priest");
    // Behind the priest: its slot comes first and the priest's slot covers it.
    const slots = [...document.querySelectorAll(".battlefield .slot")];
    const at = (id: number) => slots.findIndex((s) => s.querySelector(`[data-card-id="${id}"]`) !== null);
    expect(at(911)).toBeLessThan(at(910));
    expect(slots[at(910)]?.classList.contains("slot--covering")).toBe(true);
  });

  it("graveyard and exile are expandable counters", () => {
    setup();
    const toggles = screen.getAllByRole("button", { name: /Graveyard 0/ });
    expect(toggles).toHaveLength(2);
    fireEvent.click(toggles[0]!);
    expect(screen.getByText("empty")).toBeDefined();
    // A press inside keeps it open, one anywhere else closes it; so does Escape.
    fireEvent.pointerDown(screen.getByText("empty"));
    expect(screen.queryByText("empty")).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText("empty")).toBeNull();
    fireEvent.click(toggles[0]!);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("empty")).toBeNull();
  });
});

describe("GameTable with Forge's selection and combat", () => {
  const { type: _type, ...selection } = fixture("selection");

  function setupWithSelection() {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const view = renderIn(
      <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={onAction} />,
    );
    return { onAction, view };
  }

  it("marks the cards, players and stack items Forge reported", () => {
    const { view } = setupWithSelection();
    const mark = (ref: string) =>
      view.container.querySelector(`[data-ref="${ref}"]`)?.getAttribute("data-mark") ?? null;
    expect(mark("card:203")).toBe("selectable");
    expect(mark("card:101")).toBe("chosen");
    expect(mark("player:2")).toBe("selectable");
    expect(mark("player:1")).toBeNull();
    expect(mark("stack:302")).toBe("selectable");
    expect(mark("stack:301")).toBeNull();
    expect(screen.getByRole("button", { name: "Grizzly Bears" }).classList.contains("card--mark-selectable")).toBe(
      true,
    );
  });

  it("a stack item offered as a target sends selectStackItem, others select their source card", () => {
    const { onAction } = setupWithSelection();
    fireEvent.click(stackText("Counterspell - counter target spell"));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectStackItem", stackId: 302 });
    fireEvent.click(stackText("Lightning Bolt - deals 3 damage to Grizzly Bears"));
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
      const n = ref === null ? 0 : Array.from(ref).reduce((a, c) => a + c.charCodeAt(0), 0);
      return {
        left: n,
        top: n * 2,
        width: 40,
        height: 60,
        right: n + 40,
        bottom: n * 2 + 60,
        x: n,
        y: n * 2,
        toJSON: () => ({}),
      };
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
  const playable = {
    cardIds: [],
    min: 0,
    max: 0,
    targets: [],
    chosen: [],
    actionableIds: [101],
    autoTapIds: [],
    shownCards: [],
  };

  function setupDrag(selection: typeof playable | null) {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const view = renderIn(
      <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={onAction} />,
    );
    onAction.mockClear(); // the table sends the phase stops when it opens
    const battlefields = view.container.querySelectorAll(".player-area--you .battlefield");
    const bolt = view.container.querySelector('.player-area--you .hand [data-card-id="101"]');
    return { onAction, view, bolt: bolt!, battlefield: battlefields[0]! };
  }

  // jsdom has no DataTransfer: a minimal stand-in.
  const dataTransfer = () => ({
    setData: () => {},
    setDragImage: () => {},
    getData: () => "",
    dropEffect: "none",
    effectAllowed: "all",
  });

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

  it("the dragged card leaves its place and follows the pointer where it was grabbed until the drag ends", async () => {
    const { view, bolt, battlefield } = setupDrag(playable);
    const ghost = () => view.container.querySelector<HTMLElement>(".drag-ghost");
    const dt = dataTransfer();
    fireEvent.dragStart(bolt, { dataTransfer: dt });
    expect(ghost()).toBeNull(); // no pointer position yet
    const moveTo = (clientX: number, clientY: number) => {
      // jsdom has no DragEvent, so the position has to be set by hand.
      const over = createEvent.dragOver(battlefield, { dataTransfer: dt });
      Object.defineProperties(over, { clientX: { value: clientX }, clientY: { value: clientY } });
      fireEvent(battlefield, over);
    };
    moveTo(100, 50);
    expect(ghost()?.textContent).toContain("Lightning Bolt");
    // jsdom draws the card without a size: grabbed in the middle.
    expect([ghost()?.style.left, ghost()?.style.top, ghost()?.style.transform]).toEqual([
      "100px",
      "50px",
      "translate(-50%, -50%)",
    ]);
    moveTo(200, 80);
    expect([ghost()?.style.left, ghost()?.style.top]).toEqual(["200px", "80px"]);
    await waitFor(() => expect(bolt.classList.contains("card--lifted")).toBe(true));
    fireEvent.dragEnd(bolt);
    expect(ghost()).toBeNull();
    expect(bolt.classList.contains("card--lifted")).toBe(false);
  });

  it("a drag that ends elsewhere sends nothing", () => {
    const { onAction, bolt, battlefield } = setupDrag(playable);
    fireEvent.dragStart(bolt, { dataTransfer: dataTransfer() });
    fireEvent.dragEnd(bolt);
    expect(onAction).not.toHaveBeenCalled();
    expect(battlefield.classList.contains("battlefield--drop-target")).toBe(false);
  });

  it("a hand card Forge does not mark actionable can only be moved within the hand (phase 048)", () => {
    const { onAction, view, bolt, battlefield } = setupDrag(null);
    expect(bolt.getAttribute("draggable")).toBe("true");
    // only own hand cards: nothing on the battlefields
    expect(view.container.querySelectorAll('.battlefield [draggable="true"]')).toHaveLength(0);
    const dt = dataTransfer();
    fireEvent.dragStart(bolt, { dataTransfer: dt });
    expect(battlefield.classList.contains("battlefield--drop-target")).toBe(false);
    fireEvent.drop(battlefield, { dataTransfer: dt });
    const opponentField = view.container.querySelector(".player-area--opponent .battlefield")!;
    fireEvent.drop(opponentField, { dataTransfer: dt });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("a hand card dropped between two others moves there and the cards make room (reorderHand)", () => {
    const me = fixtureState.players[0]!;
    const more = [150, 151].map((id) => ({ ...me.hand[0]!, id, name: "Shock" }));
    const game = {
      ...fixtureState,
      players: [{ ...me, hand: [me.hand[0]!, ...more] }, ...fixtureState.players.slice(1)],
    };
    const onAction = vi.fn<(a: ClientAction) => void>();
    const view = renderIn(
      <GameTable game={game} prompt={null} buttons={null} selection={playable} onAction={onAction} />,
    );
    onAction.mockClear();
    const card = (id: number) => view.container.querySelector(`.player-area--you .hand [data-card-id="${id}"]`)!;
    [101, 150, 151].forEach((id, i) => {
      card(id).getBoundingClientRect = () => new DOMRect(i * 110, 0, 100, 140);
    });
    const hand = card(150).closest(".hand")!;
    const dt = dataTransfer();
    // jsdom has no DragEvent with coordinates: a mouse event of that type carries clientX.
    const at = (type: string, clientX: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
      Object.defineProperty(event, "dataTransfer", { value: dt });
      fireEvent(hand, event);
    };
    const sides = () => [101, 150, 151].map((id) => (card(id) as HTMLElement).style.getPropertyValue("--drop-side"));
    fireEvent.dragStart(card(101), { dataTransfer: dt });
    at("dragover", 90); // beside its own place: nothing would move
    expect(sides()).toEqual(["", "", ""]);
    at("dragover", 215);
    expect(sides()).toEqual(["-1", "-1", "1"]);
    at("drop", 215);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "reorderHand", cardId: 101, index: 1 });
    expect(sides()).toEqual(["", "", ""]);
  });

  it("right-click on the table opens no browser menu, but text fields keep it", () => {
    const { view } = setupDrag(null);
    const table = view.container.querySelector(".table")!;
    expect(fireEvent.contextMenu(table)).toBe(false); // false = default prevented
    const input = document.createElement("input");
    table.appendChild(input);
    expect(fireEvent.contextMenu(input)).toBe(true);
  });
});

describe("GameTable phase stops and pass turn", () => {
  function setupStops() {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(<GameTable game={fixtureState} prompt={null} buttons={null} onAction={onAction} />);
    return onAction;
  }

  it("sends the default stops (own main phases) when the table opens", () => {
    const onAction = setupStops();
    expect(onAction).toHaveBeenCalledWith({ kind: "setPhaseStops", ownTurn: ["MAIN1", "MAIN2"], opponentTurn: [] });
  });

  it("a toggle sends the new stops in turn order and remembers them in this browser", () => {
    const onAction = setupStops();
    const toggle = screen.getByRole("button", { name: "Stop in the opponent's turn: Declare blockers" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Stop in the opponent's turn: End step" }));
    expect(onAction).toHaveBeenLastCalledWith({
      kind: "setPhaseStops",
      ownTurn: ["MAIN1", "MAIN2"],
      opponentTurn: ["COMBAT_DECLARE_BLOCKERS", "END_OF_TURN"],
    });
    cleanup();
    const again = setupStops();
    expect(again).toHaveBeenCalledWith({
      kind: "setPhaseStops",
      ownTurn: ["MAIN1", "MAIN2"],
      opponentTurn: ["COMBAT_DECLARE_BLOCKERS", "END_OF_TURN"],
    });
  });

  it("switching a stop off sends it without that phase", () => {
    const onAction = setupStops();
    fireEvent.click(screen.getByRole("button", { name: "Stop in your turn: Main phase 2" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "setPhaseStops", ownTurn: ["MAIN1"], opponentTurn: [] });
  });

  it("an ability on the stack offers auto-yield, a spell does not", () => {
    const { view } = setup();
    expect(screen.queryByRole("button", { name: "Always pass" })).toBeNull(); // the fixture's stack: two spells
    view.unmount();
    const ability = { ...fixtureState.stack[0]!, id: 303, text: "You gain 1 life.", autoYield: false };
    const { onAction } = setup({ stack: [ability, { ...ability, id: 304, autoYield: true }] });
    fireEvent.click(screen.getByRole("button", { name: "Always pass" })); // only one: 304 has it already
    expect(onAction).toHaveBeenLastCalledWith({ kind: "startAutoYield", stackId: 303 });
  });

  it("a stack of only your own items starts open and can be folded; with an opponent's item it cannot", () => {
    const own = { ...fixtureState.stack[0]!, controllerId: fixtureState.youId };
    const { view } = setup({ stack: [own] });
    fireEvent.click(screen.getByRole("button", { name: "Fold the stack" }));
    expect(screen.queryByRole("button", { name: "Pass until the stack is empty" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stack (1, all yours) ▸" }));
    expect(screen.getByRole("button", { name: "Pass until the stack is empty" })).toBeDefined();
    view.unmount();
    setup({ stack: [{ ...own, controllerId: 2 }] });
    expect(screen.getByRole("button", { name: "Pass until the stack is empty" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Fold the stack" })).toBeNull();
  });

  it("pass until the stack is empty: only with something on the stack", () => {
    const { onAction, view } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Pass until the stack is empty" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "passUntilStackEmpty" });
    view.unmount();
    setup({ stack: [] });
    expect(screen.queryByRole("button", { name: "Pass until the stack is empty" })).toBeNull();
  });

  it("the pass button sends passUntilEndOfTurn", () => {
    const onAction = setupStops();
    fireEvent.click(screen.getByRole("button", { name: "Pass until end of turn" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "passUntilEndOfTurn" });
  });
});

describe("GameTable notices (phase 047)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("'you have priority' goes away after a moment even when the stack item resolves before that", () => {
    vi.useFakeTimers();
    const opponentItem = { ...fixtureState.stack[1]!, text: "Landfall — double the power." };
    const game = { ...fixtureState, activePlayerId: 2, stack: [opponentItem] };
    const table = (g: typeof fixtureState) => <GameTable game={g} prompt={null} buttons={null} onAction={() => {}} />;
    const view = renderIn(table(game));
    expect(screen.getByText("You have priority")).toBeDefined();
    // The trigger resolves and combat goes on, without any action from this player.
    act(() => {
      vi.advanceTimersByTime(500);
    });
    view.rerender(<LocaleProvider value="en">{table({ ...game, stack: [] })}</LocaleProvider>);
    act(() => {
      vi.advanceTimersByTime(NOTICE_MS);
    });
    expect(screen.queryByText("You have priority")).toBeNull();
  });

  it("the coin goes away after a moment even when the flip is cleared before that (phase 056)", () => {
    vi.useFakeTimers();
    const table = (coinFlip: CoinFlipState | null) => (
      <GameTable game={fixtureState} prompt={null} buttons={null} onAction={() => {}} coinFlip={coinFlip} />
    );
    const view = renderIn(table({ id: 1, playerId: 2, heads: true, startingToss: false }));
    expect(view.container.querySelector(".coin-flip")).not.toBeNull();
    // The flip ends the game: the reducer clears coinFlip on gameOver, well before the coin's time is up.
    act(() => {
      vi.advanceTimersByTime(500);
    });
    view.rerender(<LocaleProvider value="en">{table(null)}</LocaleProvider>);
    act(() => {
      vi.advanceTimersByTime(COIN_FLIP_MS);
    });
    expect(view.container.querySelector(".coin-flip")).toBeNull();
  });

  it("shows dice and a card flipped onto the battlefield for a moment, stacked, without the turn notice (phase 056)", () => {
    vi.useFakeTimers();
    renderIn(
      <GameTable
        game={fixtureState}
        prompt={null}
        buttons={null}
        onAction={() => {}}
        diceRoll={{ id: 1, dice: [{ sides: 20, result: 17 }] }}
        cardFlip={{ id: 1, cardId: 150, cardName: "Chaos Orb", timesFlipped: 2, hitNames: ["Grizzly Bears", null] }}
      />,
    );
    expect(screen.getByRole("status", { name: "Dice roll" }).textContent).toContain("17");
    expect(screen.getByLabelText("20-sided die: 17")).toBeDefined();
    expect(screen.getByText("Chaos Orb turned over 2× and landed on: Grizzly Bears, a face-down card")).toBeDefined();
    expect(document.querySelectorAll(".table-chance > .chance-box")).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(DICE_ROLL_MS);
    });
    expect(screen.queryByRole("status", { name: "Dice roll" })).toBeNull();
    expect(screen.getByText(/^Chaos Orb turned over/)).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(CARD_FLIP_MS);
    });
    expect(document.querySelector(".table-chance")).toBeNull();
  });
});

describe("GameTable with cards to choose that are not on the table", () => {
  const { type: _type, ...selection } = serverMessages
    .filter((m) => m.type === "selection")
    .find((s) => s.shownCards.length > 0)!;
  const table = (sel: SelectionState, onAction: (a: ClientAction) => void) => (
    <GameTable
      game={fixtureState}
      prompt={{ text: "Choose", cardId: 203, priority: false, shownCard: null, canRemember: false }}
      buttons={null}
      selection={sel}
      onAction={onAction}
    />
  );

  it("shows them, marks the chosen one, and a click sends selectCard", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(table(selection, onAction));
    const panel = within(screen.getByRole("region", { name: "Choose from these cards" }));
    expect(panel.getByRole("button", { name: "Opt" }).dataset["mark"]).toBe("selectable");
    expect(panel.getByRole("button", { name: "Island" }).dataset["mark"]).toBe("chosen");
    fireEvent.click(panel.getByRole("button", { name: "Opt" }));
    expect(onAction).toHaveBeenCalledWith({ kind: "selectCard", cardId: 130 });
  });

  it("cards Forge only reveals (not in cardIds): their own heading, nothing to click", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(table({ ...selection, cardIds: [], chosen: [] }, onAction));
    expect(screen.queryByRole("region", { name: "Choose from these cards" })).toBeNull();
    const panel = within(screen.getByRole("region", { name: "Revealed to you" }));
    expect(panel.queryByRole("button")).toBeNull();
    expect(document.querySelector(".shown-cards .card--clickable")).toBeNull();
  });

  it("revealed cards while Forge asks in the middle of the table: inside the question box", () => {
    renderIn(
      <GameTable
        game={fixtureState}
        prompt={{
          text: "Looking at cards in AI's hand",
          cardId: null,
          priority: false,
          shownCard: null,
          canRemember: false,
        }}
        buttons={{
          okLabel: "OK",
          cancelLabel: "End Turn",
          okEnabled: true,
          cancelEnabled: true,
          focusOk: true,
          autoPay: false,
          autoPass: false,
          autoEndMain: false,
          question: true,
          mulligan: null,
          attack: false,
          block: false,
        }}
        selection={{ ...selection, cardIds: [], chosen: [] }}
        onAction={() => {}}
      />,
    );
    expect(screen.queryByRole("region", { name: "Revealed to you" })).toBeNull();
    const box = screen.getByRole("dialog", { name: "Looking at cards in AI's hand" });
    expect(box.querySelectorAll(".prompt-question__card--revealed .card")).toHaveLength(selection.shownCards.length);
  });

  it("no such cards: no panel", () => {
    renderIn(table({ ...selection, shownCards: [] }, () => {}));
    expect(screen.queryByRole("region", { name: "Choose from these cards" })).toBeNull();
  });
});

describe("GameTable drag to target", () => {
  const priority: SelectionState = {
    cardIds: [],
    min: 0,
    max: 0,
    targets: [],
    chosen: [],
    actionableIds: [101],
    autoTapIds: [],
    shownCards: [],
  };
  const dataTransfer = () => ({
    setData: () => {},
    setDragImage: () => {},
    getData: () => "",
    dropEffect: "none",
    effectAllowed: "all",
  });

  it("dropping a spell on a card plays it, then picks that card when Forge offers it as target", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const table = (selection: SelectionState) => (
      <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={onAction} />
    );
    const view = renderIn(table(priority));
    onAction.mockClear();
    const bolt = view.container.querySelector('.player-area--you .hand [data-card-id="101"]')!;
    const bears = view.container.querySelector('[data-card-id="203"]')!;
    const dt = dataTransfer();
    fireEvent.dragStart(bolt, { dataTransfer: dt });
    fireEvent.dragOver(bears, { dataTransfer: dt });
    expect(bears.classList.contains("card--drop-hover")).toBe(true);
    fireEvent.drop(bears, { dataTransfer: dt });
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "selectCard", cardId: 101 });

    // Forge asks for a target and offers the bears and the AI: the client picks the bears once.
    view.rerender(
      <LocaleProvider value="en">
        {table({
          ...priority,
          actionableIds: [],
          cardIds: [203],
          min: 1,
          max: 1,
          targets: [{ kind: "player", id: 2 }],
        })}
      </LocaleProvider>,
    );
    expect(onAction).toHaveBeenLastCalledWith({ kind: "selectCard", cardId: 203 });
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it("forgets the dropped target as soon as you do something else", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const buttons = {
      okLabel: "Auto",
      cancelLabel: "Cancel",
      okEnabled: true,
      cancelEnabled: true,
      focusOk: true,
      autoPay: false,
      autoPass: false,
      autoEndMain: false,
      question: false,
      mulligan: null,
      attack: false,
      block: false,
    };
    const table = (selection: SelectionState) => (
      <GameTable game={fixtureState} prompt={null} buttons={buttons} selection={selection} onAction={onAction} />
    );
    const view = renderIn(table(priority));
    onAction.mockClear();
    const dt = dataTransfer();
    fireEvent.dragStart(view.container.querySelector('.player-area--you .hand [data-card-id="101"]')!, {
      dataTransfer: dt,
    });
    fireEvent.drop(view.container.querySelector('[data-card-id="203"]')!, { dataTransfer: dt });
    // The spell has no target: it is paid, and the target prompt belongs to the next spell.
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    view.rerender(<LocaleProvider value="en">{table({ ...priority, cardIds: [203], min: 1, max: 1 })}</LocaleProvider>);
    expect(onAction.mock.calls.map(([a]) => a)).toEqual([{ kind: "selectCard", cardId: 101 }, { kind: "ok" }]);
  });

  it("dropping on a player avatar picks that player if Forge offers it", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const table = (selection: SelectionState) => (
      <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={onAction} />
    );
    const view = renderIn(table(priority));
    onAction.mockClear();
    const dt = dataTransfer();
    fireEvent.dragStart(view.container.querySelector('.player-area--you .hand [data-card-id="101"]')!, {
      dataTransfer: dt,
    });
    const ai = screen.getByRole("button", { name: "Select player AI" });
    fireEvent.dragOver(ai, { dataTransfer: dt });
    fireEvent.drop(ai, { dataTransfer: dt });
    view.rerender(
      <LocaleProvider value="en">
        {table({ ...priority, cardIds: [203], min: 1, max: 1, targets: [{ kind: "player", id: 2 }] })}
      </LocaleProvider>,
    );
    expect(onAction.mock.calls.map(([a]) => a)).toEqual([
      { kind: "selectCard", cardId: 101 },
      { kind: "selectPlayer", playerId: 2 },
    ]);
  });
});

describe("GameTable drag a blocker onto an attacker", () => {
  it("sends the attacker, then the blocker; your own cards are no drop targets", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const mine = blockState.players.find((p) => p.id === 1)!.battlefield[0]!.id;
    const selection: SelectionState = {
      cardIds: [],
      min: 0,
      max: 0,
      targets: [],
      chosen: [{ kind: "card", id: 203 }],
      actionableIds: [mine],
      autoTapIds: [],
      shownCards: [],
    };
    const view = renderIn(
      <GameTable game={blockState} prompt={null} buttons={null} selection={selection} onAction={onAction} />,
    );
    onAction.mockClear();
    const dt = {
      setData: () => {},
      setDragImage: () => {},
      getData: () => "",
      dropEffect: "none",
      effectAllowed: "all",
    };
    const card = (id: number) => view.container.querySelector(`.battlefield [data-card-id="${id}"]`)!;
    expect(card(mine).getAttribute("draggable")).toBe("true");
    fireEvent.dragStart(card(mine), { dataTransfer: dt });
    expect(view.container.querySelector(".battlefield--drop-target")).toBeNull();
    fireEvent.drop(view.container.querySelector(".player-area--you .battlefield")!, { dataTransfer: dt });
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.drop(card(203), { dataTransfer: dt });
    expect(onAction.mock.calls.map(([a]) => a)).toEqual([
      { kind: "selectCard", cardId: 203 },
      { kind: "selectCard", cardId: mine },
    ]);
  });
});

describe("GameTable: a whole pile attacks (phase 076)", () => {
  const you = fixtureState.players.find((p) => p.id === fixtureState.youId)!;
  const bear = { ...fixtureState.players.find((p) => p.id !== fixtureState.youId)!.battlefield[0]!, tapped: false };
  const goblins = [501, 502, 503].map((id) => ({ ...bear, id, attachedToId: null }));
  const game: GameState = {
    ...fixtureState,
    combat: null,
    players: fixtureState.players.map((p) => (p === you ? { ...p, battlefield: goblins } : p)),
  };
  const selection: SelectionState = {
    cardIds: [],
    min: 0,
    max: 0,
    targets: [],
    chosen: [],
    actionableIds: [501, 502, 503],
    autoTapIds: [],
    shownCards: [],
  };
  const buttons = (attack: boolean): ButtonsState => ({
    okLabel: "OK",
    cancelLabel: "Alpha Strike",
    okEnabled: true,
    cancelEnabled: true,
    focusOk: true,
    autoPay: false,
    autoPass: false,
    autoEndMain: false,
    question: false,
    mulligan: null,
    attack,
    block: false,
  });
  const show = (attack: boolean) => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(
      <GameTable game={game} prompt={null} buttons={buttons(attack)} selection={selection} onAction={onAction} />,
    );
    onAction.mockClear();
    return onAction;
  };

  it("sends all its cards with one click", () => {
    const onAction = show(true);
    fireEvent.click(screen.getByRole("button", { name: /^Attack with all 3/ }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "selectCards", cardIds: [503, 502, 501] });
  });

  it("has the button only while you declare attackers", () => {
    show(false);
    expect(screen.queryByRole("button", { name: /^Attack with all 3/ })).toBeNull();
  });
});

describe("opening hand at the mulligan (buttons.mulligan)", () => {
  const question = {
    okLabel: "Keep",
    cancelLabel: "Mulligan",
    okEnabled: true,
    cancelEnabled: true,
    focusOk: true,
    autoPay: false,
    autoPass: false,
    autoEndMain: false,
    question: true,
    mulligan: "keep" as const,
    attack: false,
    block: false,
  };
  const table = (mulligan: boolean, onAction: (a: ClientAction) => void) =>
    renderIn(
      <GameTable
        game={fixtureState}
        prompt={{
          text: "AI is going first.\nDo you want to keep your hand?",
          cardId: null,
          priority: false,
          shownCard: null,
          canRemember: false,
        }}
        buttons={{ ...question, mulligan: mulligan ? "keep" : null }}
        onAction={onAction}
      />,
    );

  it("lies large in the question box, not at the bottom edge", () => {
    const { container } = table(true, vi.fn());
    const dialog = screen.getByRole("dialog");
    const hand = within(dialog).getByRole("group", { name: "Your opening hand" });
    expect(within(hand).getByRole("button", { name: "Lightning Bolt" })).toBeDefined();
    expect(within(dialog).getByText(/AI is going first/)).toBeDefined();
    expect(container.querySelectorAll(".player-area--you .hand .card")).toHaveLength(0);
  });

  it("a card click goes to Forge, Keep sends OK and Mulligan sends Cancel", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    table(true, onAction);
    onAction.mockClear(); // phase stops sent when the table opens
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lightning Bolt" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep" }));
    // Answered (phase 047): the box closes until Forge sends new buttons.
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    table(true, onAction);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Mulligan" }));
    expect(onAction.mock.calls.map(([a]) => a).filter((a) => a.kind !== "setPhaseStops")).toEqual([
      { kind: "selectCard", cardId: 101 },
      { kind: "ok" },
      { kind: "cancel" },
    ]);
  });

  it("another yes/no question keeps the hand at the bottom edge", () => {
    const { container } = table(false, vi.fn());
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByRole("group", { name: "Your opening hand" })).toBeNull();
    expect(dialog.classList.contains("prompt-question--mulligan")).toBe(false);
    expect(container.querySelectorAll(".player-area--you .hand .card")).toHaveLength(1);
  });

  it("the cards for the bottom of the library are chosen in the same view, Forge's choice marked", () => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const { container } = renderIn(
      <GameTable
        game={fixtureState}
        prompt={{
          text: "Return 1 card(s) to the bottom of your library",
          cardId: null,
          priority: false,
          shownCard: null,
          canRemember: false,
        }}
        buttons={{ ...question, okLabel: "OK", cancelLabel: "Auto", question: false, mulligan: "bottom" }}
        selection={{
          cardIds: [],
          min: 0,
          max: 0,
          targets: [],
          chosen: [{ kind: "card", id: 101 }],
          actionableIds: [],
          autoTapIds: [],
          shownCards: [],
        }}
        onAction={onAction}
      />,
    );
    onAction.mockClear();
    const dialog = screen.getByRole("dialog", { name: "Return 1 card(s) to the bottom of your library" });
    const bolt = within(dialog).getByRole("button", { name: "Lightning Bolt" });
    expect(bolt.classList.contains("card--mark-chosen")).toBe(true);
    expect(container.querySelectorAll(".player-area--you .hand .card")).toHaveLength(0);
    fireEvent.click(bolt);
    fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(onAction.mock.calls.map(([a]) => a)).toEqual([{ kind: "selectCard", cardId: 101 }, { kind: "ok" }]);
  });
});

describe("game log (phase 036)", () => {
  const entries = [
    { kind: "turn" as const, text: "Turn 3 (Sam)", cardId: null },
    { kind: "stackAdd" as const, text: "Sam cast Grizzly Bears (57)", cardId: 57 },
  ];

  it("is hidden until opened", () => {
    renderIn(<GameTable game={fixtureState} prompt={null} buttons={null} gameLog={entries} onAction={() => {}} />);
    expect(screen.queryByRole("region", { name: "Game log" })).toBeNull();
  });

  it("shows Forge's lines without card ids and closes with its button", () => {
    const onCloseLog = vi.fn();
    renderIn(
      <GameTable
        game={fixtureState}
        prompt={null}
        buttons={null}
        gameLog={entries}
        logOpen
        onCloseLog={onCloseLog}
        onAction={() => {}}
      />,
    );
    const log = screen.getByRole("region", { name: "Game log" });
    // Newest first by default (setting, phase 047).
    expect([...log.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      "Sam cast Grizzly Bears",
      "Turn 3 (Sam)",
    ]);
    fireEvent.click(within(log).getByRole("button", { name: "Close the game log" }));
    expect(onCloseLog).toHaveBeenCalledOnce();
  });

  it("copies the lines as shown, newest first, and says so", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    try {
      renderIn(
        <GameTable game={fixtureState} prompt={null} buttons={null} gameLog={entries} logOpen onAction={() => {}} />,
      );
      const log = screen.getByRole("region", { name: "Game log" });
      fireEvent.click(within(log).getByRole("button", { name: "Copy" }));
      expect(writeText).toHaveBeenCalledExactlyOnceWith("Sam cast Grizzly Bears\nTurn 3 (Sam)");
      expect(await within(log).findByRole("button", { name: "Copied" })).toBeDefined();
    } finally {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("says so while nothing has happened", () => {
    renderIn(<GameTable game={fixtureState} prompt={null} buttons={null} logOpen onAction={() => {}} />);
    expect(screen.getByText("Nothing has happened yet.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });
});

describe("GameTable dims your hand cards Forge does not offer", () => {
  const priority = (actionableIds: number[]): SelectionState => ({
    cardIds: [],
    min: 0,
    max: 0,
    targets: [],
    chosen: [],
    actionableIds,
    autoTapIds: [],
    shownCards: [],
  });
  const dimmed = (container: HTMLElement, id: number) =>
    container.querySelector(`[data-card-id="${id}"]`)!.classList.contains("card--dimmed");

  it("only your own unmarked hand cards, and only while Forge marks some card", () => {
    const render = (selection: SelectionState | null) =>
      renderIn(
        <GameTable game={fixtureState} prompt={null} buttons={null} selection={selection} onAction={() => {}} />,
      );
    let view = render(priority([999]));
    expect(dimmed(view.container, 101)).toBe(true);
    expect(dimmed(view.container, 203)).toBe(false);
    cleanup();
    view = render(priority([101]));
    expect(dimmed(view.container, 101)).toBe(false);
    expect(view.container.querySelector('[data-card-id="101"]')!.classList.contains("card--mark-actionable")).toBe(
      true,
    );
    cleanup();
    view = render(priority([]));
    expect(dimmed(view.container, 101)).toBe(false);
    cleanup();
    view = render(null);
    expect(dimmed(view.container, 101)).toBe(false);
  });
});

describe("players who are out (phase 050)", () => {
  const withOut = (ids: number[]) => ({
    ...fourPlayerState,
    players: fourPlayerState.players.map((p) => (ids.includes(p.id) ? { ...p, out: true } : p)),
  });

  it("marks an opponent who lost and dims their half", () => {
    const view = renderIn(<GameTable game={withOut([3])} prompt={null} buttons={null} onAction={() => {}} />);
    const areas = view.container.querySelectorAll(".player-area--out");
    expect(areas).toHaveLength(1);
    expect(within(areas[0] as HTMLElement).getByText("Out of the game")).toBeTruthy();
  });

  it("tells you that you are out while the others play on", () => {
    renderIn(<GameTable game={withOut([fourPlayerState.youId!])} prompt={null} buttons={null} onAction={() => {}} />);
    expect(screen.getByText(/You are out of the game/)).toBeTruthy();
  });
});
