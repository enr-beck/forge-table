import { describe, expect, it } from "vitest";
import { compareGroups, scenarioName } from "./scenarioName.ts";

describe("scenarioName", () => {
  it("takes the group and the topic from a try-<group>-<topic> file name", () => {
    expect(scenarioName("try-combat-ninjutsu-fight")).toEqual({ group: "combat", title: "Ninjutsu fight" });
    expect(scenarioName("try-cast-other-versions")).toEqual({ group: "cast", title: "Other versions" });
    expect(scenarioName("try-mode-momir")).toEqual({ group: "mode", title: "Momir" });
  });

  it("has no group without a topic after it, and for the gateway tests' boards", () => {
    expect(scenarioName("try-saga")).toEqual({ group: null, title: "Saga" });
    expect(scenarioName("dice-and-orb")).toEqual({ group: null, title: "Dice and orb" });
    expect(scenarioName("block")).toEqual({ group: null, title: "Block" });
  });

  it("orders the known groups as the docs list them, others after them, no group last", () => {
    const groups = ["rules", null, "zzz", "cast", "aaa", "combat"];
    expect([...groups].sort(compareGroups)).toEqual(["cast", "combat", "rules", "aaa", "zzz", null]);
  });
});
