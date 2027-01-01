// Reads the versions of a changelog in the format of Keep a Changelog, newest first. Used by website.mjs and
// website-reminder.mjs.

/**
 * '## [0.2.0] - 2026-12-22' gives { version: "0.2.0", day: "2026-12-22", added: [...] }, '## [Unreleased]' has no day.
 * `added` holds the entries under '### Added', each as its first line without the dash.
 */
export function versionsOf(changelog) {
  const versions = [];
  let inAdded = false;
  for (const line of changelog.split(/\r?\n/)) {
    const heading = /^## \[([^\]]+)\](?: - (\d{4}-\d\d-\d\d))?/.exec(line);
    if (heading) versions.push({ version: heading[1], day: heading[2], added: [] });
    if (/^##? /.test(line)) inAdded = false;
    else if (line.startsWith("### ")) inAdded = /^### Added\s*$/i.test(line);
    else if (inAdded && versions.length && /^[-*] /.test(line)) versions.at(-1).added.push(line.slice(2).trim());
  }
  return versions;
}
