import { describe, expect, it } from "vitest";
import { isPrintedMode, modeText } from "./modeTexts.ts";

const SIEGE =
  "As this enchantment enters, choose Mardu or Jeskai.\r\n• Mardu — If a creature attacks, more.\r\n• Jeskai — Create a Goblin — a red one.";

describe("modeText", () => {
  it("is the text after the mode's name on its line", () => {
    expect(modeText(SIEGE, "Mardu")).toBe("If a creature attacks, more.");
    expect(modeText(SIEGE, "Jeskai")).toBe("Create a Goblin — a red one.");
  });

  it("is null without a line for the mode", () => {
    expect(modeText("Choose land or nonland.", "Land")).toBeNull();
    expect(modeText(SIEGE, "Mar")).toBeNull();
  });
});

it("isPrintedMode: the option is a whole line of the card's text", () => {
  const charm = "Choose one —\n• Draw two cards.\n• Destroy target creature.";
  expect(isPrintedMode(charm, "Draw two cards.")).toBe(true);
  expect(isPrintedMode(charm, "Draw")).toBe(false);
});
