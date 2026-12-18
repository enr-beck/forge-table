import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clientMessages, serverMessages } from "./fixtures.ts";
import {
  ACTION_KINDS,
  CLIENT_MESSAGE_TYPES,
  REPLY_KINDS,
  REQUEST_KINDS,
  SERVER_MESSAGE_TYPES,
} from "./messages.ts";
import { renderFixtures } from "./render-fixtures.ts";

describe("protocol fixtures", () => {
  it("JSON files are up to date (run `npm run fixtures -w @forge-table/protocol`)", () => {
    for (const [name, json] of Object.entries(renderFixtures())) {
      const onDisk = readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
      expect(onDisk, name).toBe(json);
    }
  });

  it("cover every server message type", () => {
    expect(new Set(serverMessages.map((m) => m.type))).toEqual(new Set(SERVER_MESSAGE_TYPES));
  });

  it("cover every client message type", () => {
    expect(new Set(clientMessages.map((m) => m.type))).toEqual(new Set(CLIENT_MESSAGE_TYPES));
  });

  it("cover every request, reply and action kind", () => {
    const requests = serverMessages.flatMap((m) => (m.type === "request" ? [m.request.kind] : []));
    const replies = clientMessages.flatMap((m) => (m.type === "reply" ? [m.value.kind] : []));
    const actions = clientMessages.flatMap((m) => (m.type === "action" ? [m.action.kind] : []));
    expect(new Set(requests)).toEqual(new Set(REQUEST_KINDS));
    expect(new Set(replies)).toEqual(new Set(REPLY_KINDS));
    expect(new Set(actions)).toEqual(new Set(ACTION_KINDS));
  });
});
