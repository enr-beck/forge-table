import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { versionsOf } from "./changelog.mjs";
import { check, newEntries, reasonIn } from "./website-reminder.mjs";

const changelog = ({ unreleased = [], released = ["**Puzzles:** 375 of them"], fixed = ["A crash"] } = {}) =>
  [
    "# Changelog",
    "",
    "## [Unreleased]",
    "",
    "### Added",
    ...unreleased.map((entry) => `- ${entry}`),
    "",
    "### Fixed",
    ...fixed.map((entry) => `- ${entry}`),
    "",
    "## [0.1.0] - 2026-12-19",
    "",
    "### Added",
    ...released.map((entry) => `- ${entry}`),
    "",
  ].join("\n");

const before = changelog();
const after = changelog({ unreleased: ["**Dark mode:** for the night"] });
const line = "Website texts: not affected, because";

describe("versionsOf", () => {
  it("reads versions, days and only the entries under Added, also with Windows line ends", () => {
    const expected = [
      { version: "Unreleased", day: undefined, added: ["**Dark mode:** for the night"] },
      { version: "0.1.0", day: "2026-12-19", added: ["**Puzzles:** 375 of them"] },
    ];
    expect(versionsOf(after)).toEqual(expected);
    expect(versionsOf(after.replaceAll("\n", "\r\n"))).toEqual(expected);
  });
});

describe("newEntries", () => {
  it("names the version and the entry that is new", () => {
    expect(newEntries(before, after)).toEqual([{ version: "Unreleased", entry: "**Dark mode:** for the night" }]);
  });

  it("does not count a reworded entry, a removed one or one under another heading", () => {
    expect(newEntries(before, changelog({ released: ["**Puzzles:** hundreds of them"] }))).toEqual([]);
    expect(newEntries(after, before)).toEqual([]);
    expect(newEntries(before, changelog({ fixed: ["A crash", "Another crash"] }))).toEqual([]);
  });

  it("compares version by version: a removed entry does not hide a new one elsewhere", () => {
    expect(newEntries(before, changelog({ unreleased: ["Dark mode"], released: [] }))).toHaveLength(1);
  });

  it("counts the entries of a new release, which needs a highlight", () => {
    const release = after.replace("## [Unreleased]", "## [Unreleased]\n\n## [0.2.0] - 2026-12-30");
    expect(newEntries(after, release)).toEqual([{ version: "0.2.0", entry: "**Dark mode:** for the night" }]);
  });
});

describe("reasonIn", () => {
  it("finds the line anywhere in the description, also with the line ends of a browser", () => {
    expect(reasonIn(`What it does\r\n\r\n${line} only developers see it\r\nMore`)).toBe("only developers see it");
  });

  it.each([
    ["no description", ""],
    ["no reason", line],
    ["the copied placeholder", `${line} <reason>`],
    ["a filler", `${line} n/a`],
    ["dots", `${line} ...`],
    ["not a line of its own", `Write "${line} only developers see it"`],
    ["an invisible comment", `<!--\n${line} only developers see it\n-->`],
    ["a reason on the next line", `${line}\nonly developers see it`],
  ])("refuses %s", (_, description) => {
    expect(reasonIn(description)).toBeUndefined();
  });
});

describe("check", () => {
  it("passes without a new entry", () => {
    expect(check({ before, after: before, textsChanged: false, description: "" }).ok).toBe(true);
  });

  it("passes with a new entry and changed texts", () => {
    expect(check({ before, after, textsChanged: true, description: "" }).ok).toBe(true);
  });

  it("passes with a new entry and a reason", () => {
    const description = `${line} the texts say nothing about colours`;
    expect(check({ before, after, textsChanged: false, description }).ok).toBe(true);
  });

  it("fails otherwise and names the entry, the file and the line to copy", () => {
    const { ok, message } = check({ before, after, textsChanged: false, description: "Adds a dark mode" });
    expect(ok).toBe(false);
    expect(message).toContain("[Unreleased] **Dark mode:** for the night");
    expect(message).toContain("scripts/website.mjs");
    expect(message.split("\n")).toContain(`${line} <reason>`);
  });
});

describe("the script on a merge commit", () => {
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  // main and a branch that adds an entry, merged like GitHub does it for a pull request
  function mergedRepository(changeTexts) {
    dir = mkdtempSync(join(tmpdir(), "website-reminder-"));
    const git = (...args) =>
      execFileSync(
        "git",
        ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args],
        {
          cwd: dir,
          stdio: "pipe",
        },
      );
    const commit = (files) => {
      for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
      git("add", ".");
      git("commit", "-qm", "change");
    };
    git("init", "-q", "-b", "main");
    mkdirSync(join(dir, "scripts"));
    commit({ "CHANGELOG.md": before, "scripts/website.mjs": "old" });
    git("checkout", "-qb", "feature");
    commit({ "CHANGELOG.md": after, ...(changeTexts && { "scripts/website.mjs": "new" }) });
    git("checkout", "-q", "main");
    commit({ "other.txt": "main went on" });
    git("merge", "-q", "--no-ff", "-m", "merge", "feature");
  }

  const run = (body) =>
    spawnSync(process.execPath, [fileURLToPath(new URL("website-reminder.mjs", import.meta.url))], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, PR_BODY: body },
    });

  it("fails without a reason, passes with one, and never runs the description", () => {
    mergedRepository(false);
    const red = run("$(touch hacked) `touch hacked`");
    expect(red.status).toBe(1);
    expect(red.stdout).toContain("Dark mode");
    expect(run(`${line} the texts say nothing about colours`).status).toBe(0);
    expect(execFileSync("git", ["status", "--porcelain"], { cwd: dir, encoding: "utf8" })).toBe("");
  });

  it("passes when the texts are changed too", () => {
    mergedRepository(true);
    expect(run("").status).toBe(0);
  });
});
