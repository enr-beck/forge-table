import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // e2e/ holds the Playwright smoke test (npm run e2e), not Vitest tests.
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
