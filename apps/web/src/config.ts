/**
 * Client settings from Vite environment variables (prefix VITE_, read at build/dev-server start).
 * Defaults live only here and in apps/web/.env.example.
 */

const DEFAULT_PING_INTERVAL_MS = 15_000;

export const config = {
  /** WebSocket URL of the gateway. Default: /ws on the page's own host (see defaultGatewayUrl). */
  gatewayUrl: stringEnv(import.meta.env.VITE_GATEWAY_URL, defaultGatewayUrl(window.location)),
  /** Interval of the application-level ping. */
  pingIntervalMs: numberEnv(import.meta.env.VITE_PING_INTERVAL_MS, DEFAULT_PING_INTERVAL_MS),
};

/**
 * The gateway serves this page and the WebSocket on one origin (behind the tunnel: https → wss).
 * In development the Vite dev server forwards /ws to the gateway (vite.config.ts), so the same rule holds.
 */
export function defaultGatewayUrl(page: Pick<Location, "protocol" | "host">): string {
  return `${page.protocol === "https:" ? "wss" : "ws"}://${page.host}/ws`;
}

function stringEnv(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : fallback;
}

function numberEnv(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
