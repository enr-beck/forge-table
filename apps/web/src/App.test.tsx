import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ClientMessage, ServerMessage } from "@forge-table/protocol";
import { App } from "./App.tsx";
import type { SocketLike } from "./net/useGateway.ts";
import { fixture, requestFixture } from "./test/fixtures.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

class FakeSocket implements SocketLike {
  readyState = 0;
  onopen: SocketLike["onopen"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  onmessage: SocketLike["onmessage"] = null;
  sent: ClientMessage[] = [];
  closed = false;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data) as ClientMessage);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  open() {
    act(() => {
      this.readyState = 1;
      this.onopen?.(new Event("open"));
    });
  }
  receive(message: ServerMessage) {
    act(() => {
      this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(message) }));
    });
  }
  drop() {
    act(() => {
      this.readyState = 3;
      this.onclose?.(new CloseEvent("close"));
    });
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const createSocket = (url: string) => {
    const s = new FakeSocket(url);
    sockets.push(s);
    return s;
  };
  render(<App initialLocale="de" createSocket={createSocket} />);
  const current = () => sockets.at(-1)!;
  return { sockets, current };
}

describe("App", () => {
  it("connects to the default gateway URL and shows the status", () => {
    const { current } = setup();
    expect(current().url).toBe("ws://localhost:8080/ws");
    expect(screen.getByRole("status").textContent).toBe("Verbinde mit dem Gateway …");
    current().open();
    expect(screen.getByRole("status").textContent).toBe("Verbunden");
  });

  it("start page prefills the red aggro deck and sends startVsAi", () => {
    const { current } = setup();
    const play = screen.getByRole("button", { name: "Gegen KI spielen" }) as HTMLButtonElement;
    expect(play.disabled).toBe(true);
    current().open();
    fireEvent.change(screen.getByLabelText("Dein Name"), { target: { value: "Enrico" } });
    expect((screen.getByLabelText("Dein Deck (Textliste)") as HTMLTextAreaElement).value).toContain("4 Goblin Guide");
    fireEvent.click(play);
    const start = current().sent.find((m) => m.type === "startVsAi");
    expect(start).toMatchObject({ type: "startVsAi", playerName: "Enrico", aiDeck: null });
    expect(screen.getByText("Partie wird gestartet …")).toBeDefined();
  });

  it("plays through: state → request → reply → gameOver → new game reconnects", () => {
    const { current, sockets } = setup();
    current().open();
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    current().receive(fixture("state"));
    expect(screen.getByText("Zug 3")).toBeDefined();

    const { requestId, request } = requestFixture("confirm");
    current().receive({ type: "request", requestId, request });
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    expect(current().sent.at(-1)).toEqual({ type: "reply", requestId, value: { kind: "confirm", yes: true } });
    expect(screen.queryByRole("dialog")).toBeNull();

    // invalid reply reopens the dialog with a hint
    current().receive({ type: "error", code: "invalid_reply", text: "kaputt" });
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByRole("alert").textContent).toContain("kaputt");
    current().receive({ type: "requestCancelled", requestId });
    expect(screen.queryByRole("dialog")).toBeNull();

    current().receive(fixture("gameOver"));
    expect(screen.getByText("AI hat gewonnen.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Neue Partie" }));
    expect(sockets).toHaveLength(2);
    expect(sockets[0]!.closed).toBe(true);
    expect(screen.getByRole("button", { name: "Gegen KI spielen" })).toBeDefined();
  });

  it("concede asks for confirmation first", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    current().receive(fixture("state"));
    fireEvent.click(screen.getByRole("button", { name: "Aufgeben" }));
    expect(current().sent.some((m) => m.type === "action" && m.action.kind === "concede")).toBe(false);
    fireEvent.click(screen.getAllByRole("button", { name: "Aufgeben" }).at(-1)!);
    expect(current().sent.at(-1)).toEqual({ type: "action", action: { kind: "concede" } });
  });

  it("gateway errors appear as notices", () => {
    const { current } = setup();
    current().open();
    current().receive(fixture("error"));
    expect(screen.getByRole("alert").textContent).toContain("Unknown message type.");
  });

  it("a dropped connection during a game is reported", () => {
    const { current } = setup();
    current().open();
    fireEvent.click(screen.getByRole("button", { name: "Gegen KI spielen" }));
    current().drop();
    expect(screen.getByText("Verbindung verloren")).toBeDefined();
  });

  it("language switch changes the texts", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Sprache"), { target: { value: "en" } });
    expect(screen.getByRole("button", { name: "Play vs AI" })).toBeDefined();
  });

  it("pings every 15 s and retries after a drop", () => {
    vi.useFakeTimers();
    const { current, sockets } = setup();
    current().open();
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(current().sent).toEqual([{ type: "ping" }]);
    current().drop();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(sockets).toHaveLength(2);
  });
});
