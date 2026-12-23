import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CardState, ChooseRequest } from "@forge-table/protocol";
import { fixtureState } from "../test/fixtures.ts";
import type { GermanNames } from "../game/cardNames.ts";
import { Card } from "./Card.tsx";
import { CardNamesProvider } from "./CardNames.tsx";
import { ChooseDialog, SEARCH_FROM } from "./dialogs/ChooseDialog.tsx";

afterEach(cleanup);

const NAMES: GermanNames = new Map([
  ["Lightning Bolt", "Blitzschlag"],
  ["Forest", "Wald"],
]);
const load = () => Promise.resolve(NAMES);
const bolt: CardState = { ...fixtureState.players[0]!.hand[0]!, name: "Lightning Bolt" };

describe("German card names", () => {
  it("are shown on a card, over the printed name on an image", async () => {
    const { container } = render(
      <CardNamesProvider language="de" load={load}>
        <Card card={bolt} />
      </CardNamesProvider>,
    );
    expect(await screen.findByLabelText("Blitzschlag")).toBeTruthy();
    expect(container.querySelector(".card__name")?.textContent).toBe("Blitzschlag");
    expect(container.querySelector(".card-name-band")).toBeNull();
    fireEvent.load(container.querySelector(".card__image")!);
    expect(container.querySelector(".card-name-band")?.textContent).toBe("Blitzschlag");
  });

  it("are not loaded in English, and names stay English if loading fails", async () => {
    const never = vi.fn(load);
    render(
      <CardNamesProvider language="en" load={never}>
        <Card card={bolt} />
      </CardNamesProvider>,
    );
    expect(never).not.toHaveBeenCalled();
    cleanup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <CardNamesProvider language="de" load={() => Promise.reject(new Error("offline"))}>
        <Card card={bolt} />
      </CardNamesProvider>,
    );
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(screen.getByLabelText("Lightning Bolt")).toBeTruthy();
    warn.mockRestore();
  });

  it("are found in a list of card names by both names; other lists stay as Forge wrote them", async () => {
    const option = (label: string) => ({ label, ref: null, mana: null });
    const request: ChooseRequest = {
      kind: "choose",
      title: null,
      text: "Name a card",
      min: 1,
      max: 1,
      options: ["Lightning Bolt", "Forest", ...Array.from({ length: SEARCH_FROM }, (_, i) => `Card ${i}`)].map(option),
      sourceId: null,
      shownCards: [],
      format: { name: "Modern", inFormat: [0, 1] },
      unplayable: [],
    };
    const onReply = vi.fn();
    const dialog = (r: ChooseRequest) => (
      <CardNamesProvider language="de" load={load}>
        <ChooseDialog request={r} cards={new Map()} onReply={onReply} />
      </CardNamesProvider>
    );
    const { rerender } = render(dialog(request));
    await screen.findByText("Blitzschlag");
    for (const query of ["blitz", "bolt"]) {
      fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
      expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Blitzschlag"]);
    }
    fireEvent.click(screen.getByText("Blitzschlag"));
    expect(onReply).toHaveBeenCalledWith({ kind: "indices", indices: [0] });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    rerender(dialog({ ...request, format: null }));
    expect(screen.getByText("Forest")).toBeTruthy();
  });
});
