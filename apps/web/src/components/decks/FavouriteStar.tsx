import { useT } from "../../i18n/I18nContext.tsx";
import { useFavourites } from "../../decks/favourites.ts";

/** Star that marks a deck as a favourite (phase 045); `favourite` names the deck (decks/favourites.ts). */
export function FavouriteStar({ favourite, name }: { favourite: string; name: string }) {
  const t = useT();
  const favourites = useFavourites();
  const on = favourites.has(favourite);
  return (
    <button
      type="button"
      className={`favourite-star ${on ? "favourite-star--on" : ""}`}
      aria-pressed={on}
      aria-label={t(on ? "favourites.unmark" : "favourites.mark", { name })}
      title={t(on ? "favourites.unmark" : "favourites.mark", { name })}
      onClick={(e) => {
        e.stopPropagation();
        favourites.toggle(favourite);
      }}
    >
      {on ? "★" : "☆"}
    </button>
  );
}
