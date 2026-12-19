import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { OK_LOCK_MS, PromptBar } from "./PromptBar.tsx";
import { renderIn } from "../test/render.tsx";
import type { ButtonsState } from "../game/reducer.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const buttons: ButtonsState = {
  okLabel: "Attack",
  cancelLabel: "No attack",
  okEnabled: true,
  cancelEnabled: false,
  focusOk: true,
  autoPay: false,
  autoPass: false,
  autoEndMain: false,
  question: false,
};

function setup(b: ButtonsState | null = buttons) {
  const onAction = vi.fn<(a: ClientAction) => void>();
  const onConcede = vi.fn();
  renderIn(
    <PromptBar
      prompt={{ text: "Declare attackers.", cardId: null }}
      buttons={b}
      onAction={onAction}
      onConcede={onConcede}
    />,
  );
  return { onAction, onConcede };
}

describe("PromptBar", () => {
  it("shows Forge's prompt and button labels", () => {
    setup();
    expect(screen.getByText("Declare attackers.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Attack" })).toBeDefined();
  });

  it("ok/cancel send actions; disabled buttons cannot be clicked", () => {
    const { onAction } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Attack" }));
    expect(onAction).toHaveBeenCalledWith({ kind: "ok" });
    const cancel = screen.getByRole("button", { name: "No attack" }) as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);
  });

  it("ignores the second click of a double click on OK, also when the next prompt is already there", () => {
    vi.useFakeTimers();
    const { onAction } = setup({ ...buttons, cancelEnabled: true });
    const ok = screen.getByRole("button", { name: "Attack" });
    fireEvent.click(ok);
    vi.advanceTimersByTime(OK_LOCK_MS - 1);
    fireEvent.click(ok);
    expect(onAction).toHaveBeenCalledTimes(1);
    // only OK is locked
    fireEvent.click(screen.getByRole("button", { name: "No attack" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "cancel" });

    vi.advanceTimersByTime(1);
    fireEvent.click(ok);
    expect(onAction).toHaveBeenCalledTimes(3);
    expect(onAction).toHaveBeenLastCalledWith({ kind: "ok" });
  });

  it("focuses the button Forge asks for", () => {
    setup();
    expect(document.activeElement?.textContent).toBe("Attack");
    cleanup();
    setup({ ...buttons, cancelEnabled: true, focusOk: false });
    expect(document.activeElement?.textContent).toBe("No attack");
  });

  it("falls back to translated labels", () => {
    setup({ ...buttons, okLabel: null, cancelLabel: null });
    expect(screen.getByRole("button", { name: "OK" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
  });

  it("has no own undo button (Forge labels its second button Undo when it can undo)", () => {
    setup({ ...buttons, cancelLabel: "Undo (1)", cancelEnabled: true });
    expect(screen.getAllByRole("button", { name: /undo/i })).toHaveLength(1);
  });

  it("concede asks first", () => {
    const { onAction, onConcede } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Concede" }));
    expect(onConcede).toHaveBeenCalled();
    expect(onAction).not.toHaveBeenCalledWith({ kind: "concede" });
  });
});

describe("yes/no question (buttons.question)", () => {
  const question: ButtonsState = {
    ...buttons,
    okLabel: "Yes",
    cancelLabel: "No",
    cancelEnabled: true,
    focusOk: false,
    question: true,
  };

  it("is asked in the middle of the table, not in the prompt box", () => {
    const { onAction } = setup(question);
    const dialog = screen.getByRole("dialog", { name: "Declare attackers." });
    const box = screen.getByRole("region", { name: "prompt" });
    expect(within(box).queryByText("Declare attackers.")).toBeNull();
    expect(within(box).queryByRole("button", { name: "Yes" })).toBeNull();
    expect(document.activeElement?.textContent).toBe("No"); // Forge's default answer
    fireEvent.click(within(dialog).getByRole("button", { name: "No" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "cancel" });
  });

  it("a click on Yes sends OK; other prompts open no dialog", () => {
    const { onAction } = setup(question);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
    cleanup();
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("PromptBar mana symbols", () => {
  it("draws {…} in Forge's prompt as mana symbols", () => {
    renderIn(
      <PromptBar
        prompt={{ text: "Pay Mana Cost: {1}{R}", cardId: 7 }}
        buttons={null}
        onAction={() => {}}
        onConcede={() => {}}
      />,
    );
    expect(screen.getByText(/Pay Mana Cost:/)).toBeDefined();
    const generic = screen.getByLabelText("{1}");
    expect(generic.classList.contains("mana-symbol--generic")).toBe(true);
    expect(screen.getByLabelText("{R}").classList.contains("mana-symbol--r")).toBe(true);
  });
});
