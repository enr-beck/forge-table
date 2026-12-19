import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const json = (path: string) => JSON.parse(read(path)) as { version: string; dependencies?: Record<string, string> };

/** The gateway takes its version (also in the User-Agent to Scryfall) from pom.xml. */
describe("release version", () => {
  it("is the same in every package.json and in the gateway's pom.xml", () => {
    const version = json("package.json").version;
    const web = json("apps/web/package.json");
    expect(web.version).toBe(version);
    expect(web.dependencies?.["@forge-table/protocol"]).toBe(version);
    expect(json("packages/protocol/package.json").version).toBe(version);
    expect(/<artifactId>gateway<\/artifactId>\s*<version>([^<]+)</.exec(read("apps/gateway/pom.xml"))?.[1]).toBe(
      version,
    );
  });
});
