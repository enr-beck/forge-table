import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import type { ButtonsState } from "../game/reducer.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { AUTO_DEFAULTS } from "../game/autoSettings.ts";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const priority: ButtonsState = {
  okLabel: "OK",
  cancelLabel: "End Turn",
  okEnabled: true,
  cancelEnabled: true,
  focusOk: true,
  autoPay: false,
  autoPass: false,
  autoEndMain: false,
  question: false,
  mulligan: null,
  attack: false,
  block: false,
};
const pay: ButtonsState = { ...priority, okLabel: "Auto", cancelLabel: "Cancel", autoPay: true };

function setup(initial = true) {
  let autoPay = initial;
  const onAction = vi.fn<(a: ClientAction) => void>();
  const table = (buttons: ButtonsState) => (
    <GameTable
      game={fixtureState}
      prompt={null}
      buttons={buttons}
      auto={{ ...AUTO_DEFAULTS, autoPay }}
      onAction={onAction}
    />
  );
  const view = renderIn(table(priority));
  onAction.mockClear(); // the table sends the phase stops when it opens
  const show = (buttons: ButtonsState) => view.rerender(<LocaleProvider value="en">{table(buttons)}</LocaleProvider>);
  const set = (on: boolean) => {
    autoPay = on;
  };
  return { onAction, show, set };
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

  it("off: Forge's payment prompt stays; switching it on pays the open prompt", () => {
    const { onAction, show, set } = setup(false);
    show(pay);
    expect(onAction).not.toHaveBeenCalled();
    set(true);
    show(pay);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
  });
});
