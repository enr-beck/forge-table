import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach } from "vitest";
import type { ChooseRequest, ClientMessage, RequestPayload } from "@forge-table/protocol";
import { RequestDialog } from "./RequestDialog.tsx";
import { cardIndex } from "../../game/display.ts";
import { fixtureState, requestFixture, serverMessages } from "../../test/fixtures.ts";
import { renderIn } from "../../test/render.tsx";

afterEach(cleanup);

const cards = cardIndex(fixtureState);

function open(requestId: number, request: RequestPayload, error: string | null = null) {
  const onSend = vi.fn<(m: ClientMessage) => void>();
  renderIn(<RequestDialog open={{ requestId, request, submitted: false, error }} cards={cards} onSend={onSend} />);
  return onSend;
}

describe("confirm", () => {
  it("sends yes/no with Forge's labels", () => {
    const { requestId, request } = requestFixture("confirm");
    const onSend = open(requestId, request);
    expect(screen.getByRole("heading", { name: "Mulligan" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Mulligan" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId, value: { kind: "confirm", yes: false } });
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId, value: { kind: "confirm", yes: true } });
  });

  it("previews the referenced cards", () => {
    const { requestId, request } = requestFixture("confirm");
    open(requestId, request);
    expect(screen.getByText("Lightning Bolt")).toBeDefined();
  });
});

describe("choose", () => {
  it("single choice answers on click", () => {
    const { requestId, request } = requestFixture("choose");
    const onSend = open(requestId, request);
    fireEvent.click(screen.getByRole("button", { name: /^AI$/ }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [1] } });
  });

  it("an option for a hidden card shows no name", () => {
    const { requestId, request } = requestFixture("choose");
    open(requestId, request);
    expect(screen.getAllByText("Hidden card").length).toBeGreaterThan(0);
  });

  it("multi choice respects min/max and sends sorted indices", () => {
    const { requestId, request } = requestFixture("choose");
    const onSend = open(requestId, { ...request, min: 1, max: 2 });
    const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Confirm" });
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Any color/ }));
    fireEvent.click(screen.getByRole("button", { name: /^AI$/ }));
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [1, 3] } });
  });

  it("min 0 allows an empty answer", () => {
    const { requestId, request } = requestFixture("choose");
    const onSend = open(requestId, { ...request, min: 0, max: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [] } });
  });
});

describe("choose a mode of a card", () => {
  const some = [...cards.values()].find((c) => !c.hidden);
  if (some === undefined) throw new Error("fixture has a visible card");
  const modes = (text: string, labels: string[]): ChooseRequest => ({
    kind: "choose",
    title: null,
    text: "Choose",
    min: 1,
    max: 1,
    options: labels.map((label) => ({ label, ref: { kind: "card", id: 998 }, mana: null })),
    sourceId: null,
    shownCards: [{ ...some, id: 998, name: "Some Siege", text }],
    format: null,
    unplayable: [],
  });

  it("shows below each name what the mode does, and the card once", () => {
    const onSend = open(
      9,
      modes("Choose A or B.\n• Mardu — Draw a card.\n• Jeskai — Gain 1 life.", ["Mardu", "Jeskai"]),
    );
    expect(screen.getByRole("button", { name: /Mardu/ }).textContent).toContain("Draw a card.");
    expect(document.querySelectorAll('[data-card-id="998"]')).toHaveLength(1);
    expect(document.querySelector(".choose-modes__text")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Jeskai.*Gain 1 life/ }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId: 9, value: { kind: "indices", indices: [1] } });
  });

  it("shows the card's whole text if it has no line for each name", () => {
    open(9, modes("Choose land or nonland. Reveal cards.", ["Land", "Nonland"]));
    expect(document.querySelector(".choose-modes__text")?.textContent).toBe("Choose land or nonland. Reveal cards.");
  });

  it("does not repeat the text when the options are the printed modes", () => {
    open(9, modes("Choose one —\n• Draw a card.\n• Gain 1 life.", ["Draw a card.", "Gain 1 life."]));
    expect(document.querySelector(".choose-modes__text")).toBeNull();
  });
});

describe("choose a colour or basic land type (phase 056)", () => {
  it("shows each option's mana symbol beside Forge's label and answers with its index", () => {
    const message = serverMessages.find((m) => m.type === "request" && m.requestId === 9);
    if (message?.type !== "request" || message.request.kind !== "choose") throw new Error("no colour fixture");
    const onSend = open(message.requestId, message.request);
    const symbol = (name: string) => screen.getByRole("button", { name }).querySelector(".option__mana");
    expect(symbol("White")?.className).toContain("mana-symbol--w");
    expect(symbol("Blue")?.className).toContain("mana-symbol--u");
    expect(symbol("Colorless")?.className).toContain("mana-symbol--c");
    expect(symbol("Plains")?.className).toContain("mana-symbol--w");
    // The symbol is decoration: the button's name stays Forge's label.
    fireEvent.click(screen.getByRole("button", { name: "Blue" }));
    expect(onSend).toHaveBeenCalledWith({
      type: "reply",
      requestId: message.requestId,
      value: { kind: "indices", indices: [1] },
    });
  });

  it("other options get no symbol", () => {
    const { requestId, request } = requestFixture("choose");
    open(requestId, request);
    expect(document.querySelector(".option__mana")).toBeNull();
  });
});

describe("choose with a long list (search)", () => {
  const names = (n: number) => Array.from({ length: n }, (_, i) => `Land ${String(i).padStart(3, "0")}`);
  const longRequest = (labels: string[], min = 1, max = 1): RequestPayload => ({
    kind: "choose",
    title: "Choose a land card name",
    text: "",
    min,
    max,
    options: labels.map((label) => ({ label, ref: null, mana: null })),
    sourceId: null,
    shownCards: [],
    format: null,
    unplayable: [],
  });
  const optionButtons = () => within(screen.getByRole("list")).getAllByRole("button");

  it("a short list has no search field", () => {
    const { requestId, request } = requestFixture("choose");
    open(requestId, request);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("filters by name, names starting with the text first, and answers with Forge's index", () => {
    const labels = [...names(20), "Base Camp", "Petrified Hamlet", "Academy Ruins", "Hamlet Glade"];
    const onSend = open(9, longRequest(labels));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: " HAMLET" } });
    expect(optionButtons().map((b) => b.textContent)).toEqual(["Hamlet Glade", "Petrified Hamlet"]);
    fireEvent.click(screen.getByRole("button", { name: "Petrified Hamlet" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId: 9, value: { kind: "indices", indices: [21] } });
  });

  it("a list of card names shows only the cards of your deck's format until the box is unticked", () => {
    const labels = [...names(20), "A-Base Camp", "Base Camp"];
    const request = { ...longRequest(labels), format: { name: "Standard", inFormat: [3, 21] } };
    const onSend = open(9, request);
    const box = screen.getByRole("checkbox", { name: /Only cards from Standard/ });
    expect(optionButtons().map((b) => b.textContent)).toEqual(["Land 003", "Base Camp"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "camp" } });
    expect(optionButtons().map((b) => b.textContent)).toEqual(["Base Camp"]);
    fireEvent.click(box);
    expect(optionButtons().map((b) => b.textContent)).toEqual(["A-Base Camp", "Base Camp"]);
    fireEvent.click(screen.getByRole("button", { name: "A-Base Camp" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId: 9, value: { kind: "indices", indices: [20] } });
  });

  it("draws only the first 100 matches and says how many there are", () => {
    open(9, longRequest(names(250)));
    expect(optionButtons()).toHaveLength(100);
    expect(screen.getByText(/first 100 of 250 matches/)).toBeDefined();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Land 1" } });
    expect(optionButtons()).toHaveLength(100);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Land 12" } });
    expect(optionButtons()).toHaveLength(10);
    expect(screen.queryByText(/matches –/)).toBeNull();
  });

  it("says when nothing matches", () => {
    open(9, longRequest(names(20)));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Island" } });
    expect(within(screen.getByRole("list")).queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByText("No option matches the search.")).toBeDefined();
  });

  it("keeps a selection that the search hides", () => {
    const onSend = open(9, longRequest(names(20), 1, 2));
    fireEvent.click(screen.getByRole("button", { name: "Land 003" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Land 01" } });
    fireEvent.click(screen.getByRole("button", { name: "Land 015" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId: 9, value: { kind: "indices", indices: [3, 15] } });
  });
});

describe("input", () => {
  it("sends typed text", () => {
    const { requestId, request } = requestFixture("input");
    const onSend = open(requestId, request);
    const field = screen.getByRole<HTMLInputElement>("spinbutton");
    expect(field.value).toBe("0");
    fireEvent.change(field, { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "text", text: "3" } });
  });

  it("a suggestion answers directly; cancel sends null", () => {
    const { requestId, request } = requestFixture("input");
    const onSend = open(requestId, request);
    fireEvent.click(within(screen.getByRole("group", { name: "Suggestions" })).getByRole("button", { name: "2" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId, value: { kind: "text", text: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId, value: { kind: "text", text: null } });
  });
});

describe("order", () => {
  it("moves items and sends the new order", () => {
    const { requestId, request } = requestFixture("order");
    const onSend = open(requestId, request);
    const downButtons = screen.getAllByRole("button", { name: "Move down" });
    fireEvent.click(downButtons[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [1, 0] } });
  });

  it("with min below the item count, items can be removed", () => {
    const { requestId, request } = requestFixture("order");
    const onSend = open(requestId, { ...request, min: 1, max: 2 });
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [1] } });
  });
});

describe("order with any number of items (surveil)", () => {
  it("starts with nothing chosen, so confirming at once puts no card in the graveyard", () => {
    const { requestId, request } = requestFixture("order");
    const onSend = open(requestId, { ...request, min: 0, max: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [] } });
  });
});

describe("arrange (scry)", () => {
  const place = (name: string) => within(screen.getByRole("region", { name }));
  const names = (name: string) =>
    place(name)
      .queryAllByRole("listitem")
      .map((li) => li.querySelector(".option__label")?.firstChild?.textContent);

  it("starts with every card on top and marks the one drawn first", () => {
    const { requestId, request } = requestFixture("arrange");
    const onSend = open(requestId, request);
    expect(names("Top of the library")).toEqual(["Opt", "Island"]);
    expect(names("Bottom of the library")).toEqual([]);
    expect(screen.getByText("drawn first").closest("li")?.textContent).toContain("Opt");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({
      type: "reply",
      requestId,
      value: { kind: "arrangement", top: [0, 1], bottom: [] },
    });
  });

  it("one card each way: the mark moves to the card that is drawn first now", () => {
    const { requestId, request } = requestFixture("arrange");
    const onSend = open(requestId, request);
    fireEvent.click(screen.getAllByRole("button", { name: "To the bottom" })[0]!);
    expect(names("Top of the library")).toEqual(["Island"]);
    expect(names("Bottom of the library")).toEqual(["Opt"]);
    expect(screen.getByText("drawn first").closest("li")?.textContent).toContain("Island");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({
      type: "reply",
      requestId,
      value: { kind: "arrangement", top: [1], bottom: [0] },
    });
  });

  it("changes the order within a place, and cards can come back to the top", () => {
    const { requestId, request } = requestFixture("arrange");
    const onSend = open(requestId, request);
    fireEvent.click(place("Top of the library").getAllByRole("button", { name: "Move down" })[0]!);
    expect(names("Top of the library")).toEqual(["Island", "Opt"]);
    fireEvent.click(place("Top of the library").getAllByRole("button", { name: "To the bottom" })[0]!);
    fireEvent.click(place("Bottom of the library").getByRole("button", { name: "To the top" }));
    expect(names("Top of the library")).toEqual(["Opt", "Island"]);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({
      type: "reply",
      requestId,
      value: { kind: "arrangement", top: [0, 1], bottom: [] },
    });
  });

  it("offers only the place Forge allows", () => {
    const { requestId, request } = requestFixture("arrange");
    const onSend = open(requestId, { ...request, toTop: false });
    expect(screen.queryByRole("region", { name: "Top of the library" })).toBeNull();
    expect(screen.queryByRole("button", { name: "To the top" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({
      type: "reply",
      requestId,
      value: { kind: "arrangement", top: [], bottom: [0, 1] },
    });
  });
});

describe("distribute", () => {
  it("shows the sum and sends one amount per target", () => {
    const { requestId, request } = requestFixture("distribute");
    const onSend = open(requestId, request);
    const fields = screen.getAllByRole("spinbutton");
    fireEvent.change(fields[0]!, { target: { value: "3" } });
    fireEvent.change(fields[1]!, { target: { value: "1" } });
    expect(screen.getByText("Assigned: 4 of 4")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "amounts", amounts: [3, 1] } });
  });

  it("combat damage starts with Forge's split and shows what is lethal; the player has no such number", () => {
    const { requestId, request } = requestFixture("distribute");
    const onSend = open(requestId, request);
    const values = () => screen.getAllByRole<HTMLInputElement>("spinbutton").map((f) => f.value);
    expect(values()).toEqual(["2", "2"]);
    expect(screen.getAllByText(/^lethal: /).map((e) => e.textContent)).toEqual(["lethal: 2"]);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "amounts", amounts: [2, 2] } });
  });

  it("anything but combat damage starts at zero without lethal numbers", () => {
    const { requestId, request } = requestFixture("distribute");
    open(requestId, { ...request, lethal: null, suggested: null });
    expect(screen.getAllByRole<HTMLInputElement>("spinbutton").map((f) => f.value)).toEqual(["0", "0"]);
    expect(screen.queryByText(/^lethal: /)).toBeNull();
  });

  it("damage divided among targets starts with the least for each; Confirm waits for the whole total", () => {
    const { requestId, request } = requestFixture("distribute");
    const onSend = open(requestId, { ...request, total: 3, least: 1, lethal: null, suggested: null });
    const fields = screen.getAllByRole<HTMLInputElement>("spinbutton");
    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Confirm" });
    expect(fields.map((f) => f.value)).toEqual(["1", "1"]);
    expect(screen.getByText("Assigned: 2 of 3 · at least 1 each")).toBeDefined();
    expect(confirm.disabled).toBe(true);
    fireEvent.change(fields[0]!, { target: { value: "3" } });
    fireEvent.change(fields[1]!, { target: { value: "0" } }); // the total fits, but one target has too little
    expect(confirm.disabled).toBe(true);
    fireEvent.change(fields[0]!, { target: { value: "2" } });
    fireEvent.change(fields[1]!, { target: { value: "1" } });
    fireEvent.click(confirm);
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "amounts", amounts: [2, 1] } });
  });

  it("shows Forge's text for damage divided among targets", () => {
    const { requestId, request } = requestFixture("distribute");
    open(requestId, { ...request, text: "Assign damage by Arc Lightning", lethal: null, suggested: null });
    expect(screen.getByText("Assign damage by Arc Lightning")).toBeDefined();
  });

  it("skip only when allowed, sends null", () => {
    const { requestId, request } = requestFixture("distribute");
    open(requestId, request);
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    cleanup();
    const onSend = open(requestId, { ...request, maySkip: true });
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSend).toHaveBeenCalledWith({ type: "reply", requestId, value: { kind: "amounts", amounts: null } });
  });
});

it("shows the invalid_reply hint inside the dialog", () => {
  const { requestId, request } = requestFixture("choose");
  open(requestId, request, "Index 9 out of range");
  expect(screen.getByRole("alert").textContent).toContain("Index 9 out of range");
});

describe("reveal (choose with max 0)", () => {
  it("lists the cards without selection; OK answers with no pick", () => {
    const onSend = open(9, {
      kind: "choose",
      title: null,
      text: "Looking at cards in AI's library",
      min: 0,
      max: 0,
      options: [{ label: "Forest", ref: { kind: "card", id: 999 }, mana: null }],
      sourceId: null,
      shownCards: [],
      format: null,
      unplayable: [],
    });
    expect(screen.getByText("Forest")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Forest/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId: 9, value: { kind: "indices", indices: [] } });
  });

  it('a list Forge only shows: titled as information, its "=== Main Deck ===" lines as headings', () => {
    open(9, {
      kind: "choose",
      title: null,
      text: "AI can't play these cards well from AI's Deck",
      min: 0,
      max: 0,
      options: [
        { label: "=== Main Deck ===", ref: null, mana: null },
        { label: "Abundance", ref: null, mana: null },
      ],
      sourceId: null,
      shownCards: [],
      format: null,
      unplayable: [],
    });
    expect(screen.getByRole("heading", { name: "Information" })).toBeDefined();
    expect(document.querySelector(".reveal-heading")?.textContent).toBe("Main Deck");
    expect(document.querySelectorAll(".option--static")).toHaveLength(1);
  });

  it("shows a revealed library card (shownCards) as a card with its preview, not only its name", () => {
    const bears = [...cards.values()].find((c) => !c.hidden);
    if (bears === undefined) throw new Error("fixture has a visible card");
    const shown = { ...bears, id: 998, zone: "library" as const, name: "Escape Tunnel" };
    open(9, {
      kind: "choose",
      title: null,
      text: "Revealed for Explore - AI's library",
      min: 0,
      max: 0,
      options: [{ label: "Escape Tunnel", ref: { kind: "card", id: 998 }, mana: null }],
      sourceId: null,
      shownCards: [shown],
      format: null,
      unplayable: [],
    });
    expect(document.querySelector('.option [data-card-id="998"]')).not.toBeNull();
  });
});

describe("distribute shows its source card", () => {
  it("the card dealing the damage is shown above the targets", () => {
    const { requestId, request } = requestFixture("distribute");
    open(requestId, { ...request, sourceId: 203 });
    expect(screen.getByText("Source")).toBeDefined();
    expect(document.querySelector('.distribute-source [data-card-id="203"]')).not.toBeNull();
  });
});

describe("ability choice at the card (choose with sourceId)", () => {
  const abilityRequest = (min: number): ChooseRequest => ({
    kind: "choose",
    title: null,
    text: "Forgotten Cave",
    min,
    max: 1,
    options: [
      { label: "Play land", ref: { kind: "card", id: 101 }, mana: null },
      { label: "Cycling {R}", ref: { kind: "card", id: 101 }, mana: null },
    ],
    sourceId: 101,
    shownCards: [],
    format: null,
    unplayable: [],
  });

  function openAtCard(request: RequestPayload, withCard = true) {
    const onSend = vi.fn<(m: ClientMessage) => void>();
    renderIn(
      <>
        {withCard && <div data-ref="card:101">card on the table</div>}
        <RequestDialog open={{ requestId: 7, request, submitted: false, error: null }} cards={cards} onSend={onSend} />
      </>,
    );
    return onSend;
  }

  it("shows Forge's options as a menu at the card, not as a modal; a click answers", () => {
    const onSend = openAtCard(abilityRequest(0));
    expect(screen.queryByRole("dialog")).toBeNull();
    const menu = screen.getByRole("menu", { name: "Choose for Forgotten Cave" });
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Cycling {R}" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId: 7, value: { kind: "indices", indices: [1] } });
  });

  it("draws costs in the labels as mana symbols", () => {
    openAtCard(abilityRequest(0));
    const cycling = screen.getByRole("menuitem", { name: "Cycling {R}" });
    expect(cycling.querySelector(".mana-symbol--r")?.textContent).toBe("R");
  });

  it("greys out what Forge says cannot be played now (unplayable); the playable ones still answer", () => {
    const onSend = openAtCard({ ...abilityRequest(0), unplayable: [1] });
    const cycling = screen.getByRole<HTMLButtonElement>("menuitem", { name: "Cycling {R}" });
    expect(cycling.disabled).toBe(true);
    fireEvent.click(cycling);
    expect(onSend).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Play land" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Play land" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId: 7, value: { kind: "indices", indices: [0] } });
  });

  it("greys them out in the modal too, when the card is not on screen", () => {
    openAtCard({ ...abilityRequest(0), unplayable: [0] }, false);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Play land/ }).disabled).toBe(true);
  });

  it("with min 0, Cancel and Escape answer with no pick", () => {
    const onSend = openAtCard(abilityRequest(0));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId: 7, value: { kind: "indices", indices: [] } });
    onSend.mockClear();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onSend).toHaveBeenCalledExactlyOnceWith({
      type: "reply",
      requestId: 7,
      value: { kind: "indices", indices: [] },
    });
  });

  it("with min 1 there is no cancel entry", () => {
    openAtCard(abilityRequest(1));
    expect(screen.queryByRole("menuitem", { name: "Cancel" })).toBeNull();
    expect(screen.getAllByRole("menuitem")).toHaveLength(2);
  });

  it("falls back to the modal when the card is not on screen", () => {
    openAtCard(abilityRequest(0), false);
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("sideboard (phase 012)", () => {
  it("starts with the last deck, moves cards both ways and sends the new deck as indices", () => {
    const { requestId, request } = requestFixture("sideboard");
    const onSend = open(requestId, request);
    expect(screen.getByRole("heading", { name: "Sideboard" })).toBeDefined();
    expect(screen.queryByText("Game 2 of 3: change your deck")).toBeNull();
    const deck = within(screen.getByRole("region", { name: "Deck" }));
    const side = within(screen.getByRole("region", { name: "Sideboard" }));
    expect(screen.getByRole("heading", { name: "Deck (2 cards)" })).toBeDefined();
    expect(deck.getByText("×2")).toBeDefined();
    fireEvent.click(side.getByRole("button", { name: "Liliana, Dreadhorde General" }));
    fireEvent.click(deck.getByRole("button", { name: "Grizzly Bears" }));
    expect(screen.getByRole("heading", { name: "Deck (2 cards)" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Play with this deck" }));
    // main = [bear 0, bear 1], sideboard = [walker = index 2]; one bear went out, the walker came in.
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [1, 2] } });
    fireEvent.click(screen.getByRole("button", { name: "Undo changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Play with this deck" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "reply", requestId, value: { kind: "indices", indices: [0, 1] } });
  });

  it("without a title from Forge it has its own", () => {
    const { requestId, request } = requestFixture("sideboard");
    open(requestId, { ...request, title: null });
    expect(screen.getByRole("heading", { name: "Sideboard for the next game" })).toBeDefined();
  });
});
