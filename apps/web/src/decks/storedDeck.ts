import defaultDeck from "../../../../decks/mono-red-chandra-ramp.txt?raw";
import { DECK_KEY } from "../game/startChoices.ts";
import { readStored } from "../net/storage.ts";
import { currentSampleText } from "./sampleDecks.ts";

/** The deck used last time in this browser (a renamed sample deck under its current text), or the mono red sample deck. */
export function storedDeck(): string {
  const stored = readStored("local", DECK_KEY);
  return stored === null ? defaultDeck : currentSampleText(stored);
}
