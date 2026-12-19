import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { ReplayScreen } from "./ReplayScreen.tsx";
import { renderIn } from "../../test/render.tsx";
import { fixture } from "../../test/fixtures.ts";

afterEach(cleanup);

const replay = fixture("draftReplay").replay;
const log = fixture("draftLog").log;

describe("ReplayScreen", () => {
  it("waits for Forge's replay and can be closed meanwhile", () => {
    const onClose = vi.fn();
    renderIn(<ReplayScreen log={log} replay={null} onClose={onClose} />);
    expect(screen.getByRole("status").textContent).toContain("replaying");
    fireEvent.click(screen.getByRole("button", { name: "Close replay" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("steps through the draft and switches seats", () => {
    renderIn(<ReplayScreen log={log} replay={replay} onClose={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("Pack 1, pick 1 · 1 of 2");
    expect(screen.getByRole("heading", { name: "Alex’s pack (2 cards)" })).toBeTruthy();
    expect(screen.getByLabelText("Grizzly Bears, picked")).toBeTruthy();
    // Every seat's pick of this step is listed at its seat.
    expect(screen.getByRole("button", { name: /AI 2.*Liliana/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Alex’s picks so far (1)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /AI 2/ }));
    expect(screen.getByRole("heading", { name: "AI 2’s pack (2 cards)" })).toBeTruthy();
    expect(screen.getByLabelText("Liliana, Dreadhorde General, picked")).toBeTruthy();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toBe("Pack 1, pick 2 · 2 of 2");
    expect(screen.getByText("No pack in this step.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Next ▶" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "◀ Previous" }));
    expect(screen.getByRole("status").textContent).toBe("Pack 1, pick 1 · 1 of 2");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("warns when this Forge version does not reproduce the log", () => {
    renderIn(<ReplayScreen log={log} replay={{ ...replay, firstDifference: 2 }} onClose={() => {}} />, "de");
    expect(screen.getByRole("alert").textContent).toContain("ab Pick 2");
  });
});
