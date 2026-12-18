import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // Forward the WebSocket to the gateway, so the page finds it on its own origin like in production.
    // 127.0.0.1, not localhost: the gateway listens on IPv4 only, and Node may resolve localhost to ::1.
    proxy: { "/ws": { target: "ws://127.0.0.1:8080", ws: true } },
  },
  test: {
    environment: "jsdom",
    // e2e/ holds the Playwright smoke test (npm run e2e), not Vitest tests.
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
