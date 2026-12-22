import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { ClientMessage, GameMode } from "@forge-table/protocol";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { isCommanderDeck } from "../../decks/deckText.ts";
import { MAX_CHECK_CHARS } from "../../decks/deckLegality.ts";
import { useFavourites } from "../../decks/favourites.ts";
import type { DeckEditorState } from "../../game/reducer.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { DeckColors } from "./DeckFacts.tsx";
import { useDeckFacts } from "./useDeckFacts.ts";

/** Letters typed within this time belong to one search for a deck name. */
const TYPE_AHEAD_MS = 700;
/** Height of the open list at most, and its distance to the field and the edges of the window, in pixels. */
const LIST_MAX_HEIGHT = 420;
const LIST_GAP = 4;

interface DeckOption {
  /** `saved:<id>` or `sample:<id>`: also the key of the favourite and the id Forge's answer is kept under. */
  readonly value: string;
  readonly name: string;
  readonly text: string;
}

/** What Forge is asked about an option; the ids are those of My decks and the sample deck list, to share the answers. */
function checkable(option: DeckOption): { id: string; text: string } {
  return { id: option.value.replace(/^saved:/, ""), text: option.text };
}

/** Where the open list goes: below the field, or above it if there is more room. */
function listPosition(field: DOMRect): CSSProperties {
  const below = window.innerHeight - field.bottom - 2 * LIST_GAP;
  const above = field.top - 2 * LIST_GAP;
  const side: CSSProperties =
    below >= LIST_MAX_HEIGHT || below >= above
      ? { top: field.bottom + LIST_GAP, maxHeight: Math.min(LIST_MAX_HEIGHT, below) }
      : { bottom: window.innerHeight - field.top + LIST_GAP, maxHeight: Math.min(LIST_MAX_HEIGHT, above) };
  return { left: field.left, minWidth: field.width, maxWidth: window.innerWidth - field.left - LIST_GAP, ...side };
}

/**
 * Picks one of the player's saved decks (phase 016) or a sample deck from `decks/`: choosing one
 * replaces the deck text, which stays editable. Shows the matching deck while the text is unchanged,
 * otherwise "Choose a deck…". Only decks of the game mode (phase 039): decks with a Commander section for
 * the modes with a commander (Brawl from phase 040, Oathbreaker and Tiny Leaders from phase 043), the others and the
 * sample decks for Constructed. Favourites (phase 045) come first, in a group of their own. On the start page and, from
 * phase 047, in the room.
 *
 * Each deck carries Forge's colours as mana symbols. A native select shows only text, so this is a button with a list
 * of its own, with the keys of a native one (arrows, Home, End, Enter, Escape, typing a name). Forge is asked about
 * the shown deck at once, about the others when the list first opens.
 */
export function DeckSelect({
  deck,
  saved,
  mode,
  editor,
  connected,
  onSend,
  onPick,
}: {
  deck: string;
  saved: readonly SavedDeck[];
  mode: GameMode;
  editor: DeckEditorState;
  connected: boolean;
  /** checkDeckFormats, for the colours. */
  onSend: (message: ClientMessage) => void;
  onPick: (text: string) => void;
}) {
  const t = useT();
  const id = useId();
  const favourites = useFavourites();
  const fieldRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  /** Position of the open list; null = closed. */
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const [active, setActive] = useState(0);
  const [everOpened, setEverOpened] = useState(false);
  const open = position !== null;

  const groups = useMemo(() => {
    const withCommander = mode !== "constructed";
    const mine: DeckOption[] = saved
      .filter((d) => isCommanderDeck(d.text) === withCommander)
      .map((d) => ({ value: `saved:${d.id}`, name: d.name || t("decks.unnamed"), text: d.text }));
    const samples: DeckOption[] = (withCommander ? [] : sampleDecks).map((d) => ({
      value: `sample:${d.id}`,
      name: d.name,
      text: d.text,
    }));
    const isFavourite = (o: DeckOption) => favourites.has(o.value);
    return [
      { label: t("start.favourites"), options: [...mine, ...samples].filter(isFavourite) },
      { label: t("start.myDecks"), options: mine.filter((o) => !isFavourite(o)) },
      { label: t("start.sampleDecks"), options: samples.filter((o) => !isFavourite(o)) },
    ].filter((g) => g.options.length > 0);
  }, [saved, mode, favourites, t]);
  const options = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const current = options.find((o) => o.text === deck);

  const asked = useMemo(
    () =>
      (everOpened ? options : options.filter((o) => o === current))
        .filter((o) => o.text.length <= MAX_CHECK_CHARS)
        .map(checkable),
    [everOpened, options, current],
  );
  const factsOf = useDeckFacts(asked, editor, connected, onSend);
  const colorsOf = (option: DeckOption) => {
    const facts = factsOf(checkable(option));
    return facts === undefined ? null : <DeckColors colors={facts.colors} />;
  };

  // The list is placed once, relative to the window: it closes when the page moves under it, like a native one.
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.target instanceof Node && listRef.current?.contains(e.target)) return;
      setPosition(null);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  // Keeps the active deck in view, without scrolling the page.
  useEffect(() => {
    const list = listRef.current;
    const option = list?.querySelector<HTMLElement>(".deck-select__option--active");
    if (!open || !list || !option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    const bottom = option.offsetTop + option.offsetHeight;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [open, active]);

  const show = () => {
    if (fieldRef.current === null) return;
    setEverOpened(true);
    setActive(current === undefined ? 0 : options.indexOf(current));
    setPosition(listPosition(fieldRef.current.getBoundingClientRect()));
  };

  const pick = (option: DeckOption | undefined) => {
    setPosition(null);
    if (option) onPick(option.text);
  };

  /** Jumps to the next deck whose name starts with the letters typed; the same letter again goes on to the next one. */
  const typeAhead = (key: string, now: number) => {
    const before = now - typed.current.at < TYPE_AHEAD_MS ? typed.current.text : "";
    const text = before + key.toLowerCase();
    typed.current = { text, at: now };
    const repeated = text === key.toLowerCase().repeat(text.length);
    const search = repeated ? key.toLowerCase() : text;
    const from = repeated ? active + 1 : active;
    const found = options.findIndex((_, i) =>
      options[(from + i) % options.length]?.name.toLowerCase().startsWith(search),
    );
    if (found >= 0) setActive((from + found) % options.length);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || (e.altKey && !e.key.startsWith("Arrow"))) return;
    const typing = e.timeStamp - typed.current.at < TYPE_AHEAD_MS;
    if (e.key.length === 1 && (e.key !== " " || (open && typing))) {
      if (!open) show();
      typeAhead(e.key, e.timeStamp);
    } else if (!open) {
      // Enter and Space open the list through the button's click.
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      show();
    } else if (e.key === "ArrowDown") setActive(Math.min(active + 1, options.length - 1));
    else if (e.key === "ArrowUp") setActive(Math.max(active - 1, 0));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(options.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(options[active]);
    else if (e.key === "Escape") setPosition(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="deck-select">
      <button
        ref={fieldRef}
        type="button"
        role="combobox"
        className="input deck-select__field"
        aria-label={t("start.sampleDeck")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && options.length > 0 ? `${id}-${active}` : undefined}
        onClick={() => (open ? setPosition(null) : show())}
        onKeyDown={onKeyDown}
        onBlur={() => setPosition(null)}
      >
        <span className="deck-select__name">{current?.name ?? t("start.sampleDeckChoose")}</span>
        {current && colorsOf(current)}
      </button>
      {position && (
        <div
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={t("start.sampleDeck")}
          className="deck-select__list"
          style={position}
          // The focus stays on the field, which closes the list when it loses it.
          onMouseDown={(e) => e.preventDefault()}
        >
          {groups.map((group, g) => (
            <div key={group.label} role="group" aria-labelledby={`${id}-group-${g}`}>
              <div id={`${id}-group-${g}`} className="deck-select__group">
                {group.label}
              </div>
              {group.options.map((option) => {
                const index = options.indexOf(option);
                return (
                  <div
                    key={option.value}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={option === current}
                    className={
                      index === active ? "deck-select__option deck-select__option--active" : "deck-select__option"
                    }
                    onMouseMove={() => setActive(index)}
                    onClick={() => pick(option)}
                  >
                    <span className="deck-select__name">{option.name}</span>
                    {colorsOf(option)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
