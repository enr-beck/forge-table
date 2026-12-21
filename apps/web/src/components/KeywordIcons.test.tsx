import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { KeywordIcons, KeywordIconsSetting, KeywordListIcon, keywordIcon } from "./KeywordIcons.tsx";
import { renderIn } from "../test/render.tsx";
import { toKeywordIconStyle } from "../game/keywordIcons.ts";

afterEach(cleanup);

const kw = (...titles: string[]) => titles.map((title) => ({ title, reminder: "" }));

describe("keyword icons", () => {
  it("picks an icon by Forge's title, with Ward's cost", () => {
    expect(keywordIcon("Flying")).toEqual({ key: "flying", amount: null });
    expect(keywordIcon("Ward {2}")).toEqual({ key: "ward", amount: "2" });
    expect(keywordIcon("Protection from red")?.key).toBe("protection");
    expect(keywordIcon("Flanking")).toBeNull();
  });

  it("reads an unknown stored value as the default", () => {
    expect(toKeywordIconStyle(null)).toBe("medallions");
    expect(toKeywordIconStyle("on")).toBe("medallions");
    expect(toKeywordIconStyle("strip")).toBe("strip");
  });

  it("shows at most three, the rest as +N", () => {
    renderIn(<KeywordIcons keywords={kw("Flying", "First Strike", "Lifelink", "Vigilance")} />);
    expect(screen.getByRole("img", { name: "Flying" })).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
  });

  it("takes the layout from the setting", () => {
    const { container } = renderIn(
      <KeywordIconsSetting.Provider value="chips">
        <KeywordIcons keywords={kw("Flying")} />
      </KeywordIconsSetting.Provider>,
    );
    expect(container.querySelector(".card__keywords--chips")).not.toBeNull();
  });

  it("shows nothing when the setting is off", () => {
    renderIn(
      <KeywordIconsSetting.Provider value="off">
        <KeywordIcons keywords={kw("Flying")} />
      </KeywordIconsSetting.Provider>,
    );
    expect(screen.queryByRole("img", { name: "Flying" })).toBeNull();
  });

  it("puts an icon before a keyword's explanation, unless switched off", () => {
    renderIn(<KeywordListIcon title="Lifelink" />);
    expect(screen.getByRole("img", { name: "Lifelink" })).toBeTruthy();
    cleanup();
    renderIn(
      <KeywordIconsSetting.Provider value="off">
        <KeywordListIcon title="Lifelink" />
      </KeywordIconsSetting.Provider>,
    );
    expect(screen.queryByRole("img", { name: "Lifelink" })).toBeNull();
  });
});
