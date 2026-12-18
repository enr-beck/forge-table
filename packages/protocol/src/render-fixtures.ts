import { clientMessages, serverMessages } from "./fixtures.ts";

/** File name -> JSON text, exactly as stored in packages/protocol/fixtures/. */
export function renderFixtures(): Record<string, string> {
  return {
    "server-messages.json": JSON.stringify(serverMessages, null, 2) + "\n",
    "client-messages.json": JSON.stringify(clientMessages, null, 2) + "\n",
  };
}
