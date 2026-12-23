import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { Precon } from "@forge-table/protocol";
import { PreconBrowser } from "./PreconBrowser.tsx";
import { SHOWN_PRECONS } from "../../decks/precons.ts";
import { renderIn } from "../../test/render.tsx";

afterEach(cleanup);

/** Two full pages and five more; every second deck is red, the others are blue. */
const precons: Precon[] = Array.from({ length: 2 * SHOWN_PRECONS + 5 }, (_, i) => ({
  id: `p${i}`,
  name: `Deck ${i}`,
  source: "quest",
  kind: "theme",
  set: null,
  setName: null,
  year: null,
  colors: i % 2 === 0 ? "R" : "U",
  formats: [],
  description: null,
  cards: 60,
  commander: false,
  commanders: [],
}));

const rows = () => screen.getAllByRole("listitem").length;

describe("PreconBrowser", () => {
  it("shows more decks on demand until the list is complete, and starts over with a new filter", () => {
    renderIn(
      <PreconBrowser
        precons={precons}
        formats={[]}
        title="Decks"
        action="Play"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(rows()).toBe(SHOWN_PRECONS);
    fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
    expect(rows()).toBe(2 * SHOWN_PRECONS);
    expect(screen.getByText("Decks: 205")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(rows()).toBe(precons.length);
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "R" }));
    expect(rows()).toBe(SHOWN_PRECONS);
    expect(screen.getByRole("button", { name: "Show 3 more" })).toBeTruthy();
  });

  it("groups by kind of product: closed at first, open while searching, and each opens with a click", () => {
    const mixed = precons.slice(0, 6).map((p, i): Precon => ({ ...p, kind: i < 2 ? "duel" : "theme" }));
    renderIn(
      <PreconBrowser
        precons={mixed}
        formats={[]}
        title="Decks"
        action="Play"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    const heads = () => screen.getAllByRole("button", { expanded: false }).map((b) => b.textContent);
    expect(heads()).toEqual(["▸Duel Decks 2", "▸Theme decks 4"]);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /^Duel Decks/ }));
    expect(rows()).toBe(2);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "deck" } });
    expect(rows()).toBe(6);
    fireEvent.click(screen.getByRole("button", { name: /^Theme decks/ }));
    expect(rows()).toBe(2);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(rows()).toBe(2);
  });

  it("names the commanders in each row and shows their cards in the picked one", () => {
    const partners = ["Tymna the Weaver", "Thrasios, Triton Hero"];
    const { container } = renderIn(
      <PreconBrowser
        precons={precons.slice(0, 2).map((p, i): Precon => (i === 0 ? { ...p, commander: true, commanders: partners } : p))}
        formats={[]}
        title="Decks"
        action="Play"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    const lines = container.querySelectorAll(".commander-line");
    expect([...lines].map((l) => l.textContent)).toEqual(["Commander: Tymna the Weaver + Thrasios, Triton Hero"]);
    expect(container.querySelector(".commander-cards")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Deck 0/ }));
    expect([...container.querySelectorAll(".commander-cards .card")].map((c) => c.textContent)).toEqual(partners);
    fireEvent.click(screen.getByRole("button", { name: /^Deck 1/ }));
    expect(container.querySelector(".commander-cards")).toBeNull();
  });
});
