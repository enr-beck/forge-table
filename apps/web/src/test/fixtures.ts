import type { GameState, RequestPayload, ServerMessage } from "@forge-table/protocol";
import serverFixtures from "../../../../packages/protocol/fixtures/server-messages.json";

/**
 * The protocol package's server fixtures (checked against the Java records by the contract test).
 * JSON imports are typed with wide `string`s, so the literal unions need this cast.
 */
export const serverMessages = serverFixtures as unknown as readonly ServerMessage[];

export function fixture<T extends ServerMessage["type"]>(type: T): Extract<ServerMessage, { type: T }> {
  const m = serverMessages.find((x) => x.type === type);
  if (!m) throw new Error(`no fixture for ${type}`);
  return m as Extract<ServerMessage, { type: T }>;
}

export function requestFixture<K extends RequestPayload["kind"]>(
  kind: K,
): { requestId: number; request: Extract<RequestPayload, { kind: K }> } {
  for (const m of serverMessages) {
    if (m.type === "request" && m.request.kind === kind) {
      return { requestId: m.requestId, request: m.request as Extract<RequestPayload, { kind: K }> };
    }
  }
  throw new Error(`no request fixture for ${kind}`);
}

export const fixtureState: GameState = fixture("state").state;
