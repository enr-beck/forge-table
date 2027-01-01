// Reminds of the texts about Forge Table on softcapgames.com (TEXTS in website.mjs) when a pull request adds a feature.
// Whether the texts are right, only a reader can tell; this only makes sure that somebody thought of them.
//   node scripts/website-reminder.mjs                 the merge commit HEAD against its first parent (as in CI)
//   node scripts/website-reminder.mjs <base> <head>   any two commits, e.g. origin/main HEAD
// The description of the pull request comes from the environment variable PR_BODY.
// GitHub runs it for every pull request, see .github/workflows/website-texts.yml.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { versionsOf } from "./changelog.mjs";

const TEXTS_FILE = "scripts/website.mjs";
const LINE = "Website texts: not affected, because";

/**
 * The entries under "Added" that are new. The number of entries counts, version by version, so that rewording an old
 * entry is not a new one. A release moves entries from [Unreleased] to a new version, where they count as new: that is
 * the moment to write its highlight.
 */
export function newEntries(before, after) {
  const old = new Map(versionsOf(before).map(({ version, added }) => [version, added]));
  return versionsOf(after).flatMap(({ version, added }) => {
    const known = old.get(version) ?? [];
    if (added.length <= known.length) return [];
    const unknown = added.filter((entry) => !known.includes(entry));
    return (unknown.length ? unknown : added).map((entry) => ({ version, entry }));
  });
}

/** The reason why the texts stay as they are, or undefined if there is no such line or no real reason in it. */
export function reasonIn(description) {
  // Comments do not show on GitHub, so a line in one says nothing to a reader. The browser sends \r\n.
  const visible = description.replace(/<!--[\s\S]*?(-->|$)/g, "");
  for (const line of visible.split(/\r?\n/)) {
    if (!line.trim().toLowerCase().startsWith(LINE.toLowerCase())) continue;
    const reason = line.trim().slice(LINE.length).trim();
    // At least two words, so neither "<reason>" nor "n/a", "none" or "..." is one.
    if (!/^<[^>]*>\W*$/.test(reason) && (reason.match(/\p{L}{2,}/gu) ?? []).length >= 2) return reason;
  }
  return undefined;
}

export function check({ before, after, textsChanged, description }) {
  const entries = newEntries(before, after);
  if (!entries.length) return { ok: true, message: 'Website texts: no new entry under "Added" in CHANGELOG.md.' };
  if (textsChanged) return { ok: true, message: `Website texts: new entry, and ${TEXTS_FILE} is changed too.` };
  const reason = reasonIn(description);
  if (reason) return { ok: true, message: `Website texts: not affected, because ${reason}` };
  const list = entries.map(({ version, entry }) => {
    const short = entry.length > 140 ? `${entry.slice(0, 140)}…` : entry;
    return `  - [${version}] ${short}`;
  });
  return {
    ok: false,
    message: [
      'ERROR CHANGELOG.md has something new under "Added", but the website texts are unchanged:',
      ...list,
      "",
      `Read the texts in ${TEXTS_FILE} (TEXTS, German and English): do they still fit, is the new feature missing?`,
      "- If they need a change: change them there and run: npm run website",
      "- If they do not: put this line into the description of the pull request, with your reason:",
      "",
      `${LINE} <reason>`,
    ].join("\n"),
  };
}

function main([base = "HEAD^1", head = "HEAD"]) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const { ok, message } = check({
    before: git("show", `${base}:CHANGELOG.md`),
    after: git("show", `${head}:CHANGELOG.md`),
    textsChanged: git("diff", "--name-only", base, head, "--", TEXTS_FILE).trim() !== "",
    description: process.env.PR_BODY ?? "",
  });
  console.log(message);
  if (!ok) process.exitCode = 1;
}

if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
