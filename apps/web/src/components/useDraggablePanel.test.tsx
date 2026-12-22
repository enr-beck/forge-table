import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useDraggablePanel } from "./useDraggablePanel.ts";
import { loadOffset, resetPanelPositions } from "../game/panelPosition.ts";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function Panel({ onOpen = () => {} }: { onOpen?: () => void }) {
  const panel = useDraggablePanel("log");
  return (
    <section data-testid="panel" {...panel.panelProps}>
      <h2 {...panel.handleProps}>
        Log <button onClick={onOpen}>open</button>
      </h2>
    </section>
  );
}

const handle = () => screen.getByText("Log");

function dragBy(dx: number, dy: number) {
  fireEvent.pointerDown(handle(), { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(handle(), { pointerId: 1, clientX: 100 + dx, clientY: 100 + dy });
  fireEvent.pointerUp(handle(), { pointerId: 1, clientX: 100 + dx, clientY: 100 + dy });
}

describe("useDraggablePanel", () => {
  it("moves the panel by its handle and remembers the place", () => {
    render(<Panel />);
    dragBy(30, 40);
    expect(screen.getByTestId("panel").style.translate).toBe("30px 40px");
    expect(loadOffset("log")).toEqual({ x: 30, y: 40 });
    cleanup();
    render(<Panel />);
    expect(screen.getByTestId("panel").style.translate).toBe("30px 40px");
  });

  it("does not take a tiny movement for a drag, and swallows the click that ends a drag", () => {
    const onOpen = vi.fn();
    render(<Panel onOpen={onOpen} />);
    const button = screen.getByRole("button", { name: "open" });
    fireEvent.pointerDown(button, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 12, clientY: 11 });
    fireEvent.pointerUp(button, { pointerId: 1 });
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("panel").style.translate).toBe("");

    fireEvent.pointerDown(button, { pointerId: 2, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(button, { pointerId: 2, clientX: 60, clientY: 10 });
    fireEvent.pointerUp(button, { pointerId: 2 });
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("goes back to its place on a double-click and on a reset", () => {
    render(<Panel />);
    dragBy(30, 40);
    fireEvent.doubleClick(handle());
    expect(screen.getByTestId("panel").style.translate).toBe("");
    expect(loadOffset("log")).toEqual({ x: 0, y: 0 });

    dragBy(-20, 10);
    act(() => resetPanelPositions());
    expect(screen.getByTestId("panel").style.translate).toBe("");
  });
});
