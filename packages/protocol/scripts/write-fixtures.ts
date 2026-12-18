// Writes the typed example messages to fixtures/*.json (read by the Java contract test).
// Run: npm run fixtures -w @forge-table/protocol
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderFixtures } from "../src/render-fixtures.ts";

const dir = fileURLToPath(new URL("../fixtures/", import.meta.url));
for (const [name, json] of Object.entries(renderFixtures())) {
  writeFileSync(dir + name, json);
}
console.log("fixtures written to", dir);
