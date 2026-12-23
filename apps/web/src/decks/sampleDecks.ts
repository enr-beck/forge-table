/** A deck list from the repository's `decks/` folder, offered on the start page. */
export interface SampleDeck {
  /** File name without folder and `.txt`, e.g. `red-aggro`. Stable value for the `<select>`. */
  readonly id: string;
  /** Display name from the first line `# Red Aggro - Standard`, else derived from the file name. Not unique. */
  readonly name: string;
  /** The deck list as text, exactly as in the file. */
  readonly text: string;
}

/** `../../decks/red-aggro.txt` → `red-aggro`. */
export function deckId(path: string): string {
  const file = path.slice(path.lastIndexOf("/") + 1);
  return file.replace(/\.txt$/i, "");
}

/** `red-aggro` → `Red Aggro`: dashes and underscores become spaces, each word starts upper case. */
export function deckDisplayName(id: string): string {
  return id
    .split(/[-_\s]+/)
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * The name from the deck's first line `# <Name> - <format>`, e.g. `# Red Aggro - Standard` → `Red Aggro`;
 * without such a line the name derived from the id. So two files can carry the same name.
 */
export function sampleDeckName(id: string, text: string): string {
  const first = text.split("\n", 1)[0] ?? "";
  const match = /^#\s*(.+?)\s+-\s/.exec(first);
  return match?.[1] ?? deckDisplayName(id);
}

/** Turns Vite's `{ path: text }` map into sample decks, sorted by display name, then by id. */
export function toSampleDecks(files: Readonly<Record<string, string>>): SampleDeck[] {
  return Object.entries(files)
    .map(([path, text]) => {
      const id = deckId(path);
      return { id, name: sampleDeckName(id, text), text };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id, "en"));
}

/**
 * All `decks/*.txt` files, bundled at build time; subfolders (`decks/backup/`) are not offered. A new
 * file shows up after a rebuild or a restart of the dev server.
 */
export const sampleDecks: readonly SampleDeck[] = toSampleDecks(
  import.meta.glob<string>("../../../../decks/*.txt", { query: "?raw", import: "default", eager: true }),
);

/** The deck list without its `#` lines (name, source), to recognise a sample deck whose name changed. */
function cardLines(text: string): string {
  return text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n")
    .trim();
}

/**
 * A stored deck text that is a sample deck under an older name (the name is in its first line) becomes the sample
 * deck's current text, so the start page still knows it as that sample deck; any other text stays as it is.
 */
export function currentSampleText(text: string, decks: readonly SampleDeck[] = sampleDecks): string {
  if (decks.some((d) => d.text === text)) return text;
  const cards = cardLines(text);
  return decks.find((d) => cardLines(d.text) === cards)?.text ?? text;
}

/** One of the sample decks at random; undefined without any. Tests pass their own `random` (0 ≤ n < 1). */
export function randomSampleDeck(
  decks: readonly SampleDeck[] = sampleDecks,
  random: () => number = Math.random,
): SampleDeck | undefined {
  return decks[Math.floor(random() * decks.length)];
}
