// Lists the slowest test classes and single tests from surefire's reports, and the total test time.
// CI prints it after the gateway tests (phase 057); locally after any Maven test run:
//   node scripts/slowest-tests.mjs apps/gateway/target/surefire-reports 15
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? "apps/gateway/target/surefire-reports";
const count = Number(process.argv[3] ?? 15);

if (!fs.existsSync(dir)) {
  console.log(`no surefire reports in ${dir}`);
  process.exit(0);
}

const classes = [];
const cases = [];
for (const file of fs.readdirSync(dir).filter((f) => /^TEST-.*\.xml$/.test(f))) {
  const xml = fs.readFileSync(path.join(dir, file), "utf8");
  const suite = xml.match(/<testsuite\b[^>]*>/)?.[0] ?? "";
  const name = suite.match(/\sname="([^"]+)"/)?.[1] ?? file;
  // surefire writes times like "1,234.5" for long runs
  const seconds = Number((suite.match(/\stime="([^"]+)"/)?.[1] ?? "0").replaceAll(",", ""));
  const tests = (xml.match(/<testcase\b/g) ?? []).length;
  for (const tc of xml.matchAll(/<testcase\b[^>]*>/g)) {
    const test = tc[0].match(/\sname="([^"]+)"/)?.[1] ?? "?";
    const time = Number((tc[0].match(/\stime="([^"]+)"/)?.[1] ?? "0").replaceAll(",", ""));
    cases.push({ name: `${name.replace(/^forgetable\.gateway\./, "")}.${test}`, seconds: time });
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
