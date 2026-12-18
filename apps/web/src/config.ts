/**
 * Client settings from Vite environment variables (prefix VITE_, read at build/dev-server start).
 * Defaults live only here and in apps/web/.env.example.
 */

const DEFAULT_GATEWAY_URL = "ws://localhost:8080/ws";
const DEFAULT_PING_INTERVAL_MS = 15_000;

export const config = {
  /** WebSocket URL of the gateway. */
  gatewayUrl: stringEnv(import.meta.env.VITE_GATEWAY_URL, DEFAULT_GATEWAY_URL),
  /** Interval of the application-level ping. */
  pingIntervalMs: numberEnv(import.meta.env.VITE_PING_INTERVAL_MS, DEFAULT_PING_INTERVAL_MS),
};

function stringEnv(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : fallback;
}

function numberEnv(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
