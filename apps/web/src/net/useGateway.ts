import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ClientMessage, ServerMessage } from "@forge-table/protocol";
import type { ConnectionStatus } from "../game/reducer.ts";

/** The part of the browser WebSocket the hook uses; tests pass a fake. */
export interface SocketLike {
  readyState: number;
  onopen: ((ev: Event) => unknown) | null;
  onclose: ((ev: CloseEvent) => unknown) | null;
  onerror: ((ev: Event) => unknown) | null;
  onmessage: ((ev: MessageEvent) => unknown) | null;
  send(data: string): void;
  close(): void;
}

export type SocketFactory = (url: string) => SocketLike;

export interface GatewayOptions {
  readonly url: string;
  readonly pingIntervalMs: number;
  // `send` is the one this hook returns, so the callbacks can answer at once.
  readonly onMessage: (message: ServerMessage, send: Gateway["send"]) => void;
  readonly onStatus: (status: ConnectionStatus, send: Gateway["send"]) => void;
  readonly createSocket?: SocketFactory;
}

export interface Gateway {
  /** Sends if the socket is open; returns false otherwise. */
  readonly send: (message: ClientMessage) => boolean;
  /** Closes the current connection and opens a new one (a new game needs a new connection). */
  readonly reconnect: () => void;
  readonly status: ConnectionStatus;
}

const OPEN = 1;
const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 10_000;

const browserSocket: SocketFactory = (url) => new WebSocket(url);

/**
 * Owns the WebSocket to the gateway: connects on mount, retries with backoff while closed,
 * sends a ping every `pingIntervalMs`, parses incoming JSON and hands it to `onMessage`.
 */
export function useGateway(options: GatewayOptions): Gateway {
  const { url, pingIntervalMs, createSocket = browserSocket } = options;
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const socketRef = useRef<SocketLike | null>(null);
  // Effect events: always the latest callbacks, without re-running the connect effect.
  const onMessage = useEffectEvent(options.onMessage);
  const onStatus = useEffectEvent(options.onStatus);
  const [generation, setGeneration] = useState(0);

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  }, []);

  useEffect(() => {
    let disposed = false;
    let retryMs = RETRY_MIN_MS;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;

    const report = (s: ConnectionStatus) => {
      setStatus(s);
      onStatus(s, send);
    };

    const connect = () => {
      if (disposed) return;
      report("connecting");
      const socket = createSocket(url);
      socketRef.current = socket;
      socket.onopen = () => {
        retryMs = RETRY_MIN_MS;
        report("open");
        pingTimer = setInterval(() => {
          if (socket.readyState === OPEN) socket.send(JSON.stringify({ type: "ping" } satisfies ClientMessage));
        }, pingIntervalMs);
      };
      socket.onmessage = (ev) => {
        if (typeof ev.data !== "string") return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(ev.data);
        } catch {
          return; // not JSON: ignore, the gateway only sends JSON
        }
        // The gateway is the only sender and its messages are checked by the contract test.
        onMessage(parsed as ServerMessage, send);
      };
      socket.onerror = () => {
        // onclose follows and handles the retry.
      };
      socket.onclose = () => {
        clearInterval(pingTimer);
        if (socketRef.current === socket) socketRef.current = null;
        if (disposed) return;
        report("closed");
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket) {
        socket.onclose = null;
        socket.onmessage = null;
        socket.close();
      }
    };
  }, [url, pingIntervalMs, createSocket, generation, send]);

  const reconnect = useCallback(() => setGeneration((g) => g + 1), []);

  return { send, reconnect, status };
}
