// Lists the slowest test classes and single tests from surefire's reports, and the total test time.
// CI prints it after the gateway tests (phase 057); locally after any Maven test run:
//   node scripts/slowest-tests.mjs apps/gateway/target/surefire-reports 15
// On GitHub it also writes the number of tests, the failed ones and the slowest to the page of the run.
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? "apps/gateway/target/surefire-reports";
const count = Number(process.argv[3] ?? 15);

const summary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};

if (!fs.existsSync(dir)) {
  summary("## Gateway tests\n\nNo results: the tests did not start, see the log.");
  console.log(`no surefire reports in ${dir}`);
  process.exit(0);
}

const classes = [];
const cases = [];
const failed = [];
let skipped = 0;
for (const file of fs.readdirSync(dir).filter((f) => /^TEST-.*\.xml$/.test(f))) {
  // without what the tests printed: that can contain anything, also "<failure>"
  const xml = fs.readFileSync(path.join(dir, file), "utf8").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  const suite = xml.match(/<testsuite\b[^>]*>/)?.[0] ?? "";
  const name = suite.match(/\sname="([^"]+)"/)?.[1] ?? file;
  // surefire writes times like "1,234.5" for long runs
  const seconds = Number((suite.match(/\stime="([^"]+)"/)?.[1] ?? "0").replaceAll(",", ""));
  const tests = (xml.match(/<testcase\b/g) ?? []).length;
  for (const tc of xml.matchAll(/<testcase\b(?:[^>]*\/>|[^>]*>([\s\S]*?)<\/testcase>)/g)) {
    const test = tc[0].match(/\sname="([^"]+)"/)?.[1] ?? "?";
    const time = Number((tc[0].match(/\stime="([^"]+)"/)?.[1] ?? "0").replaceAll(",", ""));
    const fullName = `${name.replace(/^forgetable\.gateway\./, "")}.${test}`;
    cases.push({ name: fullName, seconds: time });
    if (/<(failure|error)\b/.test(tc[1] ?? "")) failed.push(fullName);
    else if (/<skipped\b/.test(tc[1] ?? "")) skipped++;
  }
  classes.push({ name: name.replace(/^forgetable\.gateway\./, ""), seconds, tests });
}

classes.sort((a, b) => b.seconds - a.seconds);
const total = classes.reduce((sum, c) => sum + c.seconds, 0);
console.log(`Slowest test classes (${classes.length} classes, ${total.toFixed(0)} s test time in all JVMs):`);
for (const c of classes.slice(0, count)) {
  const share = total > 0 ? ((100 * c.seconds) / total).toFixed(0) : "0";
  console.log(
    `${c.seconds.toFixed(1).padStart(7)} s ${share.padStart(3)} %  ${String(c.tests).padStart(3)} tests  ${c.name}`,
  );
}

cases.sort((a, b) => b.seconds - a.seconds);
console.log("Slowest single tests:");
for (const c of cases.slice(0, count)) {
  console.log(`${c.seconds.toFixed(1).padStart(7)} s  ${c.name}`);
}

// Names come from the XML and are escaped for HTML already; the rest would be read as Markdown.
const code = (name) => `<code>${name.replace(/[|*_`~[\]\\]/g, (c) => `&#${c.charCodeAt(0)};`)}</code>`;
const table = (head, rows) => [`| Seconds | ${head} |`, "|---:|---|", ...rows].join("\n");
const passed = cases.length - failed.length - skipped;
summary(
  [
    "## Gateway tests",
    `${passed} passed, ${failed.length} failed, ${skipped} skipped in ${classes.length} classes, ${total.toFixed(0)} s test time in all JVMs.`,
    ...(failed.length > 0 ? [`**Failed**\n\n${failed.map((name) => `- ❌ ${code(name)}`).join("\n")}`] : []),
    `<details><summary>Slowest tests</summary>\n`,
    table(
      "Class",
      classes.slice(0, count).map((c) => `| ${c.seconds.toFixed(1)} | ${code(c.name)}, ${c.tests} tests |`),
    ),
    table(
      "Test",
      cases.slice(0, count).map((c) => `| ${c.seconds.toFixed(1)} | ${code(c.name)} |`),
    ),
    "</details>",
  ].join("\n\n"),
);
