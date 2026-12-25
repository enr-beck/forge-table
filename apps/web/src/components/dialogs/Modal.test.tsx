import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Modal } from "./Modal.tsx";

afterEach(cleanup);

const dialog = (title: string, onClose: () => void, children = <p>text</p>) => (
  <Modal title={title} closeLabel={`Close ${title}`} onClose={onClose}>
    {children}
  </Modal>
);

describe("Modal", () => {
  it("closes with the cross, with Escape and with a click beside it, not with one inside", () => {
    const onClose = vi.fn();
    const { container } = render(dialog("Decks", onClose));
    fireEvent.click(screen.getByText("text"));
    expect(onClose).toHaveBeenCalledTimes(0);
    fireEvent.click(screen.getByRole("button", { name: "Close Decks" }));
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(container.firstElementChild!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("Escape closes only the dialog opened last", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<>{dialog("Decks", first)}</>);
    rerender(
      <>
        {dialog("Decks", first)}
        {dialog("Cards", second)}
      </>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(0);
    rerender(<>{dialog("Decks", first)}</>);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("takes the focus: the field with autoFocus, otherwise the cross", () => {
    const { unmount } = render(dialog("Decks", () => {}));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close Decks" }));
    unmount();
    render(dialog("Decks", () => {}, <input aria-label="search" autoFocus />));
    expect(document.activeElement).toBe(screen.getByLabelText("search"));
  });
});
