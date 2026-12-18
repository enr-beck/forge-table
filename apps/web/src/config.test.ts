import { describe, expect, it } from "vitest";
import { defaultGatewayUrl } from "./config";

describe("defaultGatewayUrl", () => {
  it("uses wss behind https (tunnel)", () => {
    expect(defaultGatewayUrl({ protocol: "https:", host: "abc-def.trycloudflare.com" })).toBe(
      "wss://abc-def.trycloudflare.com/ws",
    );
  });

  it("uses ws on plain http and keeps the port", () => {
    expect(defaultGatewayUrl({ protocol: "http:", host: "localhost:5173" })).toBe("ws://localhost:5173/ws");
  });
});
