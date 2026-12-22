import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, renderHook, screen } from "@testing-library/react";
import type { ClientAction } from "@forge-table/protocol";
import { GameTable } from "./GameTable.tsx";
import type { ButtonsState } from "../game/reducer.ts";
import { fixtureState } from "../test/fixtures.ts";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { AUTO_DEFAULTS, type AutoSettings } from "../game/autoSettings.ts";
import { AUTO_PASS_DELAY_MS } from "../game/timings.ts";
import { useAutoPass } from "./useAutoPass.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

const canRespond: ButtonsState = {
  okLabel: "OK",
  cancelLabel: "Undo",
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
const cannotRespond: ButtonsState = { ...canRespond, autoPass: true };

const nothingToPlay: ButtonsState = { ...canRespond, autoEndMain: true };

function setup(settings: Partial<AutoSettings> = {}) {
  const auto = { ...AUTO_DEFAULTS, ...settings };
  let game = fixtureState; // your own main phase 1
  const onAction = vi.fn<(a: ClientAction) => void>();
  const table = (buttons: ButtonsState) => (
    <GameTable game={game} auto={auto} prompt={null} buttons={buttons} onAction={onAction} />
  );
  const view = renderIn(table(canRespond));
  onAction.mockClear(); // the table sends the phase stops when it opens
  const show = (buttons: ButtonsState) => view.rerender(<LocaleProvider value="en">{table(buttons)}</LocaleProvider>);
  const setPhase = (phase: string) => {
    game = { ...game, phase };
  };
  return { onAction, show, setPhase };
}
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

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

  it("off: you are asked", () => {
    const { onAction, show } = setup({ autoPass: false });
    show(cannotRespond);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe("end the main phase when nothing is left to play", () => {
  const ok = { kind: "ok" } as const;
  const clickCard = () => fireEvent.click(screen.getByRole("button", { name: "Grizzly Bears" }));

  it("off: the phase stays open", () => {
    const { onAction, show } = setup({ autoEndMain: false });
    clickCard();
    show(nothingToPlay);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalledWith(ok);
  });

  it("on (default): waits for your first card in the phase, then ends it after the delay", () => {
    const { onAction, show } = setup();
    show(nothingToPlay);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalled();
    clickCard();
    show({ ...nothingToPlay });
    wait(AUTO_PASS_DELAY_MS - 1);
    expect(onAction).not.toHaveBeenCalledWith(ok);
    wait(1);
    expect(onAction).toHaveBeenLastCalledWith(ok);
  });

  it("main phase 2 ends without a card click once you ended main phase 1 yourself", () => {
    const { onAction, show, setPhase } = setup();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    onAction.mockClear();
    setPhase("MAIN2");
    show(nothingToPlay);
    wait(AUTO_PASS_DELAY_MS - 1);
    expect(onAction).not.toHaveBeenCalled();
    wait(1);
    expect(onAction).toHaveBeenCalledExactlyOnceWith(ok);
  });

  it("main phase 2 stays open while you can still play something", () => {
    const { onAction, show, setPhase } = setup();
    clickCard();
    setPhase("MAIN2");
    show({ ...canRespond });
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalledWith(ok);
  });

  it.each(["nothing", "only something in the upkeep"])("main phase 2 waits for you if you did %s this turn", (did) => {
    const { onAction, show, setPhase } = setup();
    if (did !== "nothing") {
      setPhase("UPKEEP");
      show({ ...canRespond });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      onAction.mockClear();
    }
    setPhase("MAIN2");
    show(nothingToPlay);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("after Undo it waits for you", () => {
    const { onAction, show } = setup({ autoEndMain: true });
    clickCard();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    show(nothingToPlay);
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalledWith(ok);
  });
});

describe("cards skipped for this turn pass with the settings off (phase 047)", () => {
  const off: AutoSettings = { ...AUTO_DEFAULTS, autoPass: false, autoEndMain: false };
  const run = (skipped: { pass: boolean; endMain: boolean }, phase: string) => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    const hook = renderHook((buttons: ButtonsState) => useAutoPass(off, buttons, 3, phase, onAction, skipped), {
      initialProps: canRespond,
    });
    return { onAction, hook };
  };

  it("on the stack: passes after the delay", () => {
    const { onAction } = run({ pass: true, endMain: false }, "COMBAT_DECLARE_BLOCKERS");
    wait(AUTO_PASS_DELAY_MS);
    expect(onAction).toHaveBeenCalledWith({ kind: "ok" });
  });

  it("in your main phase 1: only after you clicked a card in it", () => {
    const { onAction, hook } = run({ pass: false, endMain: true }, "MAIN1");
    wait(AUTO_PASS_DELAY_MS * 2);
    expect(onAction).not.toHaveBeenCalled();
    act(() => hook.result.current.noteAction({ kind: "selectCard", cardId: 101 }));
    hook.rerender({ ...canRespond }); // Forge's next prompt after the click
    wait(AUTO_PASS_DELAY_MS);
    expect(onAction).toHaveBeenCalledWith({ kind: "ok" });
  });
});
