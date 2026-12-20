import { defineConfig, devices } from "@playwright/test";

/**
 * For temporary scenes run by .claude/skills/browser-check/browser-check.sh, which starts the gateway
 * and sets both variables. The smoke test uses playwright.config.ts.
 */
export default defineConfig({
  testDir: ".",
  testMatch: ["tmp-scene-*.spec.ts"],
  timeout: 120_000,
  expect: { timeout: 30_000 },
  // Scenes are independent games in their own rooms.
  fullyParallel: true,
  workers: 3,
  reporter: "list",
  outputDir: `${process.env.FT_SCENE_OUT}/playwright`,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.FT_SCENE_URL,
    locale: "en-US",
    viewport: { width: 1280, height: 800 },
    // Claude cloud workspace: its pre-installed Chromium is older than the pinned Playwright (planning/learnings).
    ...(process.env.FT_CHROMIUM ? { launchOptions: { executablePath: process.env.FT_CHROMIUM } } : {}),
  },
});
