/** A deck list from the repository's `decks/` folder, offered on the start page. */
export interface SampleDeck {
  /** File name without folder and `.txt`, e.g. `red-aggro`. Stable value for the `<select>`. */
  readonly id: string;
  /** Display name derived from the file name, e.g. `Red Aggro`. */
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

/** Turns Vite's `{ path: text }` map into sample decks, sorted by display name. */
export function toSampleDecks(files: Readonly<Record<string, string>>): SampleDeck[] {
  return Object.entries(files)
    .map(([path, text]) => {
      const id = deckId(path);
      return { id, name: deckDisplayName(id), text };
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

/** One of the sample decks at random; undefined without any. Tests pass their own `random` (0 ≤ n < 1). */
export function randomSampleDeck(
  decks: readonly SampleDeck[] = sampleDecks,
  random: () => number = Math.random,
): SampleDeck | undefined {
  return decks[Math.floor(random() * decks.length)];
}
