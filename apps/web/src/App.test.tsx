import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App.tsx";

describe("App", () => {
  it("renders the German title and protocol version", () => {
    render(<App locale="de" />);
    expect(screen.getByRole("heading", { name: "forge-table" })).toBeDefined();
    expect(screen.getByText("Protokollversion 1")).toBeDefined();
  });
});
