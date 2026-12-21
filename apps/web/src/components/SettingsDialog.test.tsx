import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ServerMessage } from "@forge-table/protocol";
import { App } from "../App.tsx";
import type { SocketLike } from "../net/useGateway.ts";
import { AUTO_KEYS, loadAutoSettings } from "../game/autoSettings.ts";
import { BACKGROUND_STYLES, loadBackgroundsSetting, loadBrightness } from "../game/backgrounds.ts";
import { HAND_ZOOM_DEFAULT, loadHandZoom } from "../game/handZoom.ts";
import { LIFT_PLAYABLE_KEY, loadLiftPlayable } from "../game/liftPlayable.ts";
import { loadStackSide } from "../game/stackSide.ts";
import { fixture } from "../test/fixtures.ts";
import { AUTO_PASS_DELAY_MS } from "./useAutoPass.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.useRealTimers();
});

function setup() {
  const sent: string[] = [];
  const socket: SocketLike = {
    readyState: 1,
    onopen: null,
    onclose: null,
    onerror: null,
    onmessage: null,
    send: (data: string) => void sent.push(data),
    close: () => {},
  };
  render(<App initialLocale="en" createSocket={() => socket} />);
  const receive = (message: ServerMessage) =>
    act(() => {
      socket.onmessage?.(new MessageEvent("message", { data: JSON.stringify(message) }));
    });
  return { receive, sent, oks: () => sent.filter((m) => m.includes('"kind":"ok"')).length };
}
const open = () => fireEvent.click(screen.getByRole("button", { name: "Settings" }));
const tab = (name: string) => screen.getByRole("tab", { name });
const openPage = (name: string) => {
  open();
  fireEvent.click(tab(name));
};
const box = (name: RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });

describe("settings popup", () => {
  it("opens from the header and closes with the button and Escape", () => {
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();
    open();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    open();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the defaults and remembers changes in the browser", () => {
    setup();
    open();
    expect(box(/Auto mana usage/).checked).toBe(true);
    expect(box(/can't respond/).checked).toBe(true);
    expect(box(/End my main phase/).checked).toBe(true);
    expect(box(/Order simultaneous triggers/).checked).toBe(true);
    fireEvent.click(box(/End my main phase/));
    fireEvent.click(box(/Auto mana usage/));
    fireEvent.click(box(/Order simultaneous triggers/));
    expect(localStorage.getItem(AUTO_KEYS.autoEndMain)).toBe("off");
    expect(loadAutoSettings()).toEqual({ autoPay: false, autoPass: true, autoEndMain: false, orderTriggers: false });
  });

  it("has a page per topic, moves with the arrow keys and opens again on the page last used", () => {
    setup();
    open();
    expect(screen.getAllByRole("tab").map((x) => x.textContent)).toEqual([
      "Game",
      "Cards",
      "Table",
      "Sound & language",
    ]);
    expect(screen.getByRole("tabpanel", { name: "Game" })).toBeDefined();
    fireEvent.keyDown(tab("Game"), { key: "ArrowLeft" });
    expect(tab("Sound & language").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("Sound & language"));
    fireEvent.keyDown(tab("Sound & language"), { key: "ArrowRight" });
    fireEvent.keyDown(tab("Game"), { key: "ArrowRight" });
    expect(screen.getByRole("tabpanel", { name: "Cards" })).toBeDefined();
    expect(screen.queryByRole("checkbox", { name: /Auto mana usage/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    open();
    expect(tab("Cards").getAttribute("aria-selected")).toBe("true");
  });

  it("changes the language at once", () => {
    setup();
    openPage("Sound & language");
    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), { target: { value: "de" } });
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeDefined();
  });

  it("header of a game: phase, active player, and concede, which asks first", () => {
    const { receive, sent } = setup();
    expect(screen.queryByRole("button", { name: "Concede" })).toBeNull();
    receive(fixture("state"));
    const info = screen.getByRole("group", { name: "Phase and active player" });
    expect(info.textContent).toContain("Main phase 1");
    expect(info.textContent).toContain("You (you)");
    const conceded = () => sent.filter((m) => m.includes('"kind":"concede"')).length;
    fireEvent.click(screen.getByRole("button", { name: "Concede" }));
    expect(conceded()).toBe(0);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /concede/i }));
    expect(conceded()).toBe(1);
  });

  it("lists the auto-yields of the running game and takes one back", () => {
    const { receive, sent } = setup();
    const message = fixture("state");
    receive({ ...message, state: { ...message.state, autoYields: [{ id: 7, text: "You gain 1 life." }] } });
    open();
    fireEvent.click(screen.getByRole("button", { name: "Ask again: You gain 1 life." }));
    expect(JSON.parse(sent.at(-1)!)).toEqual({ type: "action", action: { kind: "stopAutoYield", id: 7 } });
    receive({ ...message, state: { ...message.state, autoYields: [] } });
    expect(screen.queryByRole("heading", { name: /Always passing/ })).toBeNull();
  });

  it("stack: left by default, moves at once and is remembered", () => {
    const { receive } = setup();
    receive(fixture("state"));
    expect(document.querySelector(".table--stack-left")).not.toBeNull();
    openPage("Table");
    fireEvent.change(screen.getByRole("combobox", { name: "Stack" }), { target: { value: "right" } });
    expect(document.querySelector(".table--stack-right")).not.toBeNull();
    expect(loadStackSide()).toBe("right");
  });

  it("enlarging hand cards: a percentage that counts at once and is remembered", () => {
    const { receive } = setup();
    receive(fixture("state"));
    const zoom = () =>
      document.querySelector<HTMLElement>(".player-area--you .hand")!.style.getPropertyValue("--hand-zoom");
    expect(zoom()).toBe(String(HAND_ZOOM_DEFAULT / 100));
    openPage("Cards");
    fireEvent.change(screen.getByRole("slider", { name: /Enlarge hand cards/ }), { target: { value: "80" } });
    expect(zoom()).toBe("0.8");
    expect(loadHandZoom()).toBe(80);
  });

  it("lifting playable hand cards: on by default, counts at once and is remembered", () => {
    const { receive } = setup();
    receive(fixture("state"));
    const hand = () => document.querySelector(".player-area--you .hand")!;
    expect(hand().classList.contains("hand--lift")).toBe(true);
    openPage("Cards");
    expect(box(/Lift playable hand cards/).checked).toBe(true);
    fireEvent.click(box(/Lift playable hand cards/));
    expect(hand().classList.contains("hand--lift")).toBe(false);
    expect(localStorage.getItem(LIFT_PLAYABLE_KEY)).toBe("off");
    expect(loadLiftPlayable()).toBe(false);
  });

  it("backgrounds: the popup is there first, then a small picture per style in the own deck's colours", () => {
    const { receive } = setup();
    receive(fixture("state"));
    openPage("Table");
    const picker = within(screen.getByRole("group", { name: "Background style" }));
    expect(picker.getAllByRole("radio")).toHaveLength(BACKGROUND_STYLES.length);
    expect(picker.getByRole<HTMLInputElement>("radio", { name: "Plain" }).checked).toBe(true);
    const pictures = () => [...document.querySelectorAll(".bg-picker .table-bg[data-colors]")];
    expect(pictures()).toHaveLength(0);
    for (let i = 0; i < BACKGROUND_STYLES.length; i++) act(() => void vi.advanceTimersByTime(20));
    // All but "Off".
    expect(pictures().map((p) => p.getAttribute("data-colors"))).toEqual(BACKGROUND_STYLES.slice(1).map(() => "UR"));
    fireEvent.click(picker.getByRole("radio", { name: "Star chart" }));
    expect(document.querySelector(".table-bg--you [data-sign='U']")).not.toBeNull();
    expect(loadBackgroundsSetting()).toEqual({ style: "stars", motif: "landscape" });
    fireEvent.click(screen.getByRole("radio", { name: "Mana symbol pattern" }));
    expect(document.querySelectorAll(".table-bg--you [data-sign='U']").length).toBeGreaterThan(20);
    expect(loadBackgroundsSetting()).toEqual({ style: "stars", motif: "pattern" });
  });

  it("background brightness: counts at once, is remembered, and has no use without backgrounds", () => {
    const { receive } = setup();
    receive(fixture("state"));
    const shade = () => document.querySelector<HTMLElement>(".table-bg--you")!.style.getPropertyValue("--bg-shade");
    expect(shade()).toBe("1");
    openPage("Table");
    const slider = screen.getByRole<HTMLInputElement>("slider", { name: /Background brightness/ });
    fireEvent.change(slider, { target: { value: "75" } });
    expect(shade()).toBe("0.5");
    expect(loadBrightness()).toBe(75);
    fireEvent.click(screen.getByRole("radio", { name: "Off" }));
    expect(slider.disabled).toBe(true);
  });

  it("nothing is passed while it is open; closing it starts the wait again", () => {
    const { receive, oks } = setup();
    receive(fixture("state"));
    receive({ ...fixture("buttons"), autoPass: true });
    open();
    act(() => {
      vi.advanceTimersByTime(AUTO_PASS_DELAY_MS * 2);
    });
    expect(oks()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    act(() => {
      vi.advanceTimersByTime(AUTO_PASS_DELAY_MS);
    });
    expect(oks()).toBe(1);
  });
});
