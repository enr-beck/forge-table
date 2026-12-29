declare global {
  interface Window {
    /** Set by public/softcap-splash.js, which index.html loads first; missing in Vitest. */
    softCapSplash?: {
      /** The intro is still on the screen and has the input. */
      readonly active: boolean;
      /** Resolves when the intro is gone, at once if it does not play. */
      readonly done: Promise<void>;
    };
  }
}

/**
 * Runs the action once the intro of Soft Cap Games is over, at once if none is playing. For what would start a game
 * by itself: its sounds, dialogs and automatic passes must not happen behind the intro.
 */
export function afterIntro(run: () => void): void {
  const intro = window.softCapSplash;
  if (intro?.active) void intro.done.then(run);
  else run();
}
