import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppSection } from "../components/settings/AppSection.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { isDesktop, offerAppInstall } from "./appInstall.ts";

const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const PHONE = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36";
const TABLET = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36";

const manifestLink = () => document.head.querySelector('link[rel="manifest"]');
const show = () =>
  render(
    <LocaleProvider value="en">
      <AppSection />
    </LocaleProvider>,
  );

beforeEach(() => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(WINDOWS);
});
afterEach(() => {
  act(() => void window.dispatchEvent(new Event("appinstalled"))); // forgets an offer
  cleanup();
  manifestLink()?.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("install as an app", () => {
  it("is for computers only", () => {
    expect(isDesktop({ userAgent: WINDOWS, maxTouchPoints: 10 })).toBe(true);
    expect(isDesktop({ userAgent: MAC, maxTouchPoints: 0 })).toBe(true);
    expect(isDesktop({ userAgent: MAC, maxTouchPoints: 5 })).toBe(false); // iPad
    expect(isDesktop({ userAgent: PHONE, maxTouchPoints: 5 })).toBe(false);
    expect(isDesktop({ userAgent: TABLET, maxTouchPoints: 5 })).toBe(false);
  });

  it("shows phones neither the manifest nor the section", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(PHONE);
    offerAppInstall();
    show();
    expect(manifestLink()).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("offers a button once the browser can install, and the browser's menu otherwise", () => {
    offerAppInstall();
    expect(manifestLink()?.getAttribute("href")).toBe("/manifest.json");
    show();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/Add to Dock/)).toBeDefined();
    const prompt = vi.fn(() => Promise.resolve());
    act(() => void window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt })));
    fireEvent.click(screen.getByRole("button", { name: "Install forge-table" }));
    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers nothing in the app's own window", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(display-mode: standalone)" }));
    show();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("the window has the page's background colour (theme.css)", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8")) as Record<string, unknown>;
    const color = /--color-bg: (#\w+);/.exec(readFileSync("src/theme.css", "utf8"))?.[1];
    expect(manifest["theme_color"]).toBe(color);
    expect(manifest["background_color"]).toBe(color);
  });
});
