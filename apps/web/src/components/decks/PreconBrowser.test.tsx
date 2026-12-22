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
  set: null,
  setName: null,
  year: null,
  colors: i % 2 === 0 ? "R" : "U",
  formats: [],
  description: null,
  cards: 60,
  commander: false,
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
    expect(screen.getByText("Showing 200 of 205 decks.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(rows()).toBe(precons.length);
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "R" }));
    expect(rows()).toBe(SHOWN_PRECONS);
    expect(screen.getByRole("button", { name: "Show 3 more" })).toBeTruthy();
  });
});
