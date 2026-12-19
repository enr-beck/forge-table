import { describe, expect, it } from "vitest";
import { logText } from "./gameLog.ts";

describe("logText", () => {
  it("leaves out the card ids Forge puts after card names", () => {
    expect(logText("Lightning Bolt (121) deals 3 damage to Face-down card (H1).")).toBe(
      "Lightning Bolt deals 3 damage to Face-down card.",
    );
    expect(logText("Bot cast Lightning Bolt targeting [Face-down card (H1)]")).toBe(
      "Bot cast Lightning Bolt targeting [Face-down card]",
    );
    expect(logText("Grizzly Bears (57)")).toBe("Grizzly Bears");
  });

  it("keeps other text in parentheses", () => {
    expect(logText("Turn 3 (Sam)")).toBe("Turn 3 (Sam)");
    expect(logText("Alex keeps (7 cards)")).toBe("Alex keeps (7 cards)");
  });
});
