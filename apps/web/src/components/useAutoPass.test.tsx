import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import type { ButtonsState } from "../game/reducer.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { AUTO_PASS_DELAY_MS, AUTO_PASS_KEY } from "./useAutoPass.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

const canRespond: ButtonsState = { okLabel: "OK", cancelLabel: "Undo", okEnabled: true, cancelEnabled: true, focusOk: true, autoPay: false, autoPass: false };
const cannotRespond: ButtonsState = { ...canRespond, autoPass: true };

function setup() {
  const onAction = vi.fn<(a: ClientAction) => void>();
  const table = (buttons: ButtonsState) => (
    <GameTable game={fixtureState} prompt={null} buttons={buttons} onAction={onAction} onConcede={() => {}} />
  );
  const view = renderIn(table(canRespond));
  onAction.mockClear(); // the table sends the phase stops when it opens
  const show = (buttons: ButtonsState) => view.rerender(<LocaleProvider value="en">{table(buttons)}</LocaleProvider>);
  return { onAction, show };
}
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("auto-pass when you cannot respond", () => {
  it("on (default): passes after the delay, also for the next item on the stack", () => {
    const { onAction, show } = setup();
    show(cannotRespond);
    wait(AUTO_PASS_DELAY_MS - 1);
    expect(onAction).not.toHaveBeenCalled();
    wait(1);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
    show({ ...cannotRespond });
    wait(AUTO_PASS_DELAY_MS);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it("never passes when you can respond, nor when the prompt changes during the delay", () => {
    const { onAction, show } = setup();
    wait(AUTO_PASS_DELAY_MS * 2);
    show(cannotRespond);
    wait(AUTO_PASS_DELAY_MS / 2);
    show(canRespond);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("a click on OK during the delay is not followed by a second one", () => {
    const { onAction, show } = setup();
    show(cannotRespond);
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
  });

  it("after Undo it waits for you, until your next action", () => {
    const { onAction, show } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    show(cannotRespond);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "cancel" });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    show({ ...cannotRespond });
    wait(AUTO_PASS_DELAY_MS);
    expect(onAction).toHaveBeenCalledTimes(3);
  });

  it("off: you are asked; the browser remembers it", () => {
    const { onAction, show } = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: "Auto-pass when I can't respond" }));
    expect(localStorage.getItem(AUTO_PASS_KEY)).toBe("off");
    show(cannotRespond);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalled();
  });
});
