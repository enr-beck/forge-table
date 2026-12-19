import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import type { ButtonsState } from "../game/reducer.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { AUTO_PAY_KEY } from "./useAutoPay.ts";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const priority: ButtonsState = { okLabel: "OK", cancelLabel: "End Turn", okEnabled: true, cancelEnabled: true, focusOk: true, autoPay: false, autoPass: false };
const pay: ButtonsState = { ...priority, okLabel: "Auto", cancelLabel: "Cancel", autoPay: true };

function setup() {
  const onAction = vi.fn<(a: ClientAction) => void>();
  const table = (buttons: ButtonsState) => (
    <GameTable game={fixtureState} prompt={null} buttons={buttons} onAction={onAction} onConcede={() => {}} />
  );
  const view = renderIn(table(priority));
  onAction.mockClear(); // the table sends the phase stops when it opens
  const show = (buttons: ButtonsState) => view.rerender(<LocaleProvider value="en">{table(buttons)}</LocaleProvider>);
  return { onAction, show };
}

describe("auto mana usage", () => {
  it("on (default): pays once as soon as Forge can, and again for the next spell", () => {
    const { onAction, show } = setup();
    show({ ...pay, okEnabled: false });
    expect(onAction).not.toHaveBeenCalled();
    show(pay);
    show({ ...pay }); // Forge could not finish: the prompt stays, no endless clicking
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
    show(priority);
    show(pay);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it("other prompts, also optional costs with an Auto button, are never confirmed", () => {
    const { onAction, show } = setup();
    show({ ...pay, autoPay: false });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("off: Forge's payment prompt stays; the browser remembers it", () => {
    localStorage.setItem(AUTO_PAY_KEY, "off");
    const { onAction, show } = setup();
    show(pay);
    expect(onAction).not.toHaveBeenCalled();
    const box = screen.getByRole("checkbox", { name: "Auto mana usage" });
    fireEvent.click(box); // switched on while the prompt is open: pays it
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
    expect(localStorage.getItem(AUTO_PAY_KEY)).toBe("on");
    fireEvent.click(box);
    expect(localStorage.getItem(AUTO_PAY_KEY)).toBe("off");
  });
});
