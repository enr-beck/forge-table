/** One part of Forge's explanation of a Commander bracket, e.g. "Game Changers" with its cards and the reason. */
export interface BracketSection {
  readonly title: string;
  readonly entries: readonly string[];
}

/**
 * Forge's bracket explanation as sections (phase 075). Layout only, the words stay Forge's: sections are separated by an
 * empty line and their entries indented. Left out: the first line (the number, shown on its own) and sections where
 * Forge found nothing ("None").
 */
export function bracketSections(explanation: string): readonly BracketSection[] {
  return explanation
    .split(/\n\s*\n/)
    .slice(1)
    .map((block) => {
      const [title = "", ...entries] = block.split("\n").filter((line) => line.trim() !== "");
      return { title: title.trim(), entries: entries.map((line) => line.trim()) };
    })
    .filter(({ entries }) => entries.length > 0 && !(entries.length === 1 && entries[0] === "None"));
}
