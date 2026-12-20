import type { GameMode } from "@forge-table/protocol";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { isCommanderDeck } from "../../decks/deckText.ts";
import { useFavourites } from "../../decks/favourites.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/**
 * Picks one of the player's saved decks (phase 016) or a sample deck from `decks/`: choosing one
 * replaces the deck text, which stays editable. Shows the matching deck while the text is unchanged,
 * otherwise the neutral first entry. Only decks of the game mode (phase 039): decks with a Commander section for
 * the modes with a commander (Brawl from phase 040, Oathbreaker and Tiny Leaders from phase 043), the others and the
 * sample decks for Constructed. Favourites (phase 045) come first, in a group of their own. On the start page and, from
 * phase 047, in the room.
 */
export function DeckSelect({
  deck,
  saved,
  mode,
  onPick,
}: {
  deck: string;
  saved: readonly SavedDeck[];
  mode: GameMode;
  onPick: (text: string) => void;
}) {
  const t = useT();
  const favourites = useFavourites();
  const withCommander = mode !== "constructed";
  const mine = saved.filter((d) => isCommanderDeck(d.text) === withCommander);
  const samples = withCommander ? [] : sampleDecks;
  const options = [
    ...mine.map((d) => ({ value: `saved:${d.id}`, name: d.name || t("decks.unnamed"), text: d.text })),
    ...samples.map((d) => ({ value: `sample:${d.id}`, name: d.name, text: d.text })),
  ];
  const current = options.find((o) => o.text === deck)?.value ?? "";
  const group = (prefix: string, favourite: boolean) =>
    options
      .filter((o) => o.value.startsWith(prefix) && favourites.has(o.value) === favourite)
      .map((o) => (
        <option key={o.value} value={o.value}>
          {o.name}
        </option>
      ));
  const favouriteOptions = [...group("saved:", true), ...group("sample:", true)];
  return (
    <select
      className="input deck-select"
      aria-label={t("start.sampleDeck")}
      value={current}
      onChange={(e) => {
        const picked = options.find((o) => o.value === e.target.value);
        if (picked) onPick(picked.text);
      }}
    >
      <option value="">{t("start.sampleDeckChoose")}</option>
      {favouriteOptions.length > 0 && <optgroup label={t("start.favourites")}>{favouriteOptions}</optgroup>}
      {mine.some((d) => !favourites.has(`saved:${d.id}`)) && (
        <optgroup label={t("start.myDecks")}>{group("saved:", false)}</optgroup>
      )}
      {samples.some((d) => !favourites.has(`sample:${d.id}`)) && (
        <optgroup label={t("start.sampleDecks")}>{group("sample:", false)}</optgroup>
      )}
    </select>
  );
}

