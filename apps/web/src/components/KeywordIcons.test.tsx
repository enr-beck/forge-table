import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { KeywordIcons, KeywordIconsSetting, keywordIcon } from "./KeywordIcons.tsx";
import { renderIn } from "../test/render.tsx";

afterEach(cleanup);

const kw = (...titles: string[]) => titles.map((title) => ({ title, reminder: "" }));

describe("keyword icons", () => {
  it("picks an icon by Forge's title, with Ward's cost", () => {
    expect(keywordIcon("Flying")).toEqual({ key: "flying", amount: null });
    expect(keywordIcon("Ward {2}")).toEqual({ key: "ward", amount: "2" });
    expect(keywordIcon("Protection from red")?.key).toBe("protection");
    expect(keywordIcon("Flanking")).toBeNull();
  });

  it("shows at most three, the rest as +N", () => {
    renderIn(<KeywordIcons keywords={kw("Flying", "First Strike", "Lifelink", "Vigilance")} />);
    expect(screen.getByRole("img", { name: "Flying" })).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
  });

  it("shows nothing when the setting is off", () => {
    renderIn(
      <KeywordIconsSetting.Provider value={false}>
        <KeywordIcons keywords={kw("Flying")} />
      </KeywordIconsSetting.Provider>,
    );
    expect(screen.queryByRole("img", { name: "Flying" })).toBeNull();
  });
});
