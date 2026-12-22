import { useSyncExternalStore } from "react";

/**
 * forge-table as an app in a window of its own (an installable web app, "PWA"). Desktop only: the client is not made
 * for small screens, and browsers have no switch for that, so phones and tablets never get to see the manifest.
 * There is no service worker: without the gateway there is nothing to play, so nothing is kept for offline use.
 */

/** Chrome and Edge fire this when the page can be installed; it is not in TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

/** hidden: nothing to offer (phone, tablet, already the app's window); browser: only the browser's own menu installs. */
export type InstallState = "hidden" | "browser" | "button";

let offer: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: BeforeInstallPromptEvent | null): void {
  offer = next;
  listeners.forEach((listener) => listener());
}

export function isDesktop(nav: Pick<Navigator, "userAgent" | "maxTouchPoints">): boolean {
  // An iPad calls itself a Mac, but no Mac has a touch screen.
  const iPad = nav.userAgent.includes("Macintosh") && nav.maxTouchPoints > 1;
  return !iPad && !/Android|iPhone|iPad|iPod|Mobile/.test(nav.userAgent);
}

/** Called once before the page is drawn, because the browser makes its offer only once and early. */
export function offerAppInstall(): void {
  if (!isDesktop(navigator)) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keeps the offer for our own button; the icon in the address bar stays
    setOffer(e as BeforeInstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setOffer(null));
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = "/manifest.json";
  document.head.append(link);
}

/** Opens the browser's install dialog. An offer works only once; the browser makes a new one if it was declined. */
export function installApp(): void {
  const current = offer;
  setOffer(null);
  void current?.prompt();
}

function installState(): InstallState {
  const ownWindow = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  if (ownWindow || !isDesktop(navigator)) return "hidden";
  return offer === null ? "browser" : "button";
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppInstall(): InstallState {
  return useSyncExternalStore(subscribe, installState);
}
