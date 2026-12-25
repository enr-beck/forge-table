import { describe, expect, it } from "vitest";
import {
  cardPieces,
  markedNames,
  mentionNames,
  parseCardMarkup,
  plainText,
  splitCardMentions,
} from "./cardMentions.ts";

const deck = `# Test - Standard
4 Lightning Bolt
2 Lightning
1 Estrid, the Masked
1 Fire // Ice
20 Mountain
Sideboard
2 Opt`;

describe("card markup", () => {
  it("reads full names and shown text with the card's name", () => {
    expect(parseCardMarkup("[[Felothar|Felothar the Steadfast]]s Plan: [[Assault Formation]].")).toEqual([
      { text: "Felothar", name: "Felothar the Steadfast" },
      "s Plan: ",
      { text: "Assault Formation", name: "Assault Formation" },
      ".",
    ]);
    expect(plainText("[[Felothar|Felothar the Steadfast]]s Plan")).toBe("Felothars Plan");
    expect(markedNames("[[A]] [[b|A]] [[C]]")).toEqual(["A", "C"]);
  });

  it("leaves brackets that are no markup as text", () => {
    expect(parseCardMarkup("a [b] [[c")).toEqual(["a [b] [[c"]);
    expect(parseCardMarkup("")).toEqual([]);
  });
});

describe("card names without markup", () => {
  const names = mentionNames(deck);

  it("knows full names, faces of two-faced cards and a legendary card's short name", () => {
    expect(names.get("Lightning Bolt")).toBe("Lightning Bolt");
    expect(names.get("Estrid")).toBe("Estrid, the Masked");
    expect(names.get("Ice")).toBe("Fire // Ice");
    expect(names.get("Opt")).toBe("Opt");
  });

  it("marks whole names with the exact case, the longest first, and leaves the rest as text", () => {
    expect(splitCardMentions("Cast Lightning Bolt, then Lightning.", names)).toEqual([
      "Cast ",
      { text: "Lightning Bolt", name: "Lightning Bolt" },
      ", then ",
      { text: "Lightning", name: "Lightning" },
      ".",
    ]);
    expect(splitCardMentions("Options and mountains, ice", names)).toEqual(["Options and mountains, ice"]);
  });

  it("marks a name followed by a possessive s, but not inside a longer word", () => {
    expect(splitCardMentions("Estrids Masken und Estrid's mask, Estridx", names)).toEqual([
      { text: "Estrid", name: "Estrid, the Masked" },
      "s Masken und ",
      { text: "Estrid", name: "Estrid, the Masked" },
      "'s mask, Estridx",
    ]);
  });

  it("looks for names only outside markup", () => {
    expect(cardPieces("[[Bolt|Lightning Bolt]] or Opt", names)).toEqual([
      { text: "Bolt", name: "Lightning Bolt" },
      " or ",
      { text: "Opt", name: "Opt" },
    ]);
    expect(cardPieces("Opt", new Map())).toEqual(["Opt"]);
  });
});
