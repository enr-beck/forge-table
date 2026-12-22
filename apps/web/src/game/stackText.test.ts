import { describe, expect, it } from "vitest";
import type { CardState, StackItemState } from "@forge-table/protocol";
import { stackPieces } from "./stackText.ts";

const item = (text: string, more: Partial<StackItemState> = {}): StackItemState => ({
  id: 1,
  text,
  sourceCardId: null,
  imageKey: null,
  controllerId: 1,
  targets: [],
  autoYield: null,
  ...more,
});
const cards = (names: Record<number, string>) =>
  new Map(Object.entries(names).map(([id, name]) => [Number(id), { id: Number(id), name } as CardState]));
/** The text as shown, card names in [brackets]. */
const shown = (it: StackItemState, stack = [it], known = cards({})) =>
  stackPieces(it, stack, known)
    .map((p) => (typeof p === "string" ? p : `[${p.text}]`))
    .join("");

describe("stackPieces", () => {
  it("drops the ids and marks the spell and its target", () => {
    const shock = item("Shock (82) - Shock (82) deals 2 damage to Grizzly Bears (137). (X=2)");
    expect(shown(shock, [shock], cards({ 137: "Grizzly Bears" }))).toBe(
      "[Shock] - [Shock] deals 2 damage to [Grizzly Bears]. (X=2)",
    );
  });

  it("marks permanent spells, which Forge writes without an id", () => {
    expect(shown(item("Ornithopter - Creature 0 / 2"))).toBe("[Ornithopter] - Creature 0 / 2");
    expect(shown(item("Pithing Needle"))).toBe("[Pithing Needle]");
  });

  it("marks a countered spell by the name of its own stack item", () => {
    const counter = item("Counterspell (122) - Counter Divination (121).");
    const other = item("Divination (121) - Bot draws two cards.", { id: 2 });
    expect(shown(counter, [counter, other])).toBe("[Counterspell] - Counter [Divination].");
  });

  it("marks only known cards in an ability, also by the short name of a legend", () => {
    const trigger = item("When Estrid enters, draw a card. [Zone Changer: Serra Angel (212)]", {
      sourceCardId: 5,
      autoYield: false,
    });
    expect(shown(trigger, [trigger], cards({ 5: "Estrid, the Masked", 212: "Serra Angel" }))).toBe(
      "When [Estrid] enters, draw a card. [Zone Changer: [Serra Angel]]",
    );
    expect(shown(item("You gain 1 life", { autoYield: true }))).toBe("You gain 1 life");
  });
});
