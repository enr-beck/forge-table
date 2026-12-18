import { defineConfig, devices } from "@playwright/test";

/**
 * The one end-to-end smoke test (CLAUDE.md, section 8): two browsers, real gateway, real Forge.
 * Playwright starts the gateway (Maven, needs the Forge modules in ~/.m2: scripts/build-forge.sh)
 * and the Vite dev server, unless they are already running locally.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:5173",
    locale: "en-US",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
  },
  webServer: [
    {
      command: "mvn -q -B compile exec:exec@gateway",
      cwd: "../gateway",
      // No card images: the smoke test must not depend on Scryfall being reachable (text cards carry it).
      env: { FT_IMAGES_ENABLED: "false" },
      url: "http://127.0.0.1:8080/console/",
      // Forge loads its card database at start-up; on a cold machine that takes a while.
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: "npm run dev -- --port 5173 --strictPort",
      url: "http://localhost:5173/",
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
