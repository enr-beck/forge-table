import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { ClientMessage, GameMode } from "@forge-table/protocol";
import { sampleDecks } from "../../decks/sampleDecks.ts";
import { groupByStyle } from "../../decks/sampleStyles.ts";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { isCommanderDeck, parseDeckText } from "../../decks/deckText.ts";
import { MAX_CHECK_CHARS } from "../../decks/deckLegality.ts";
import { matchesColors, NO_COLOR_FILTER, type ColorFilterValue } from "../../decks/colorFilter.ts";
import { useFavourites } from "../../decks/favourites.ts";
import type { DeckEditorState } from "../../game/reducer.ts";
import { useCardNames } from "../CardNames.tsx";
import { useT } from "../../i18n/I18nContext.tsx";
import { ColorFilter } from "./ColorFilter.tsx";
import { DeckColors } from "./DeckFacts.tsx";
import { DeckArts } from "./DeckArts.tsx";
import { useCardsByName, useDeckLookup } from "./DeckLookup.tsx";
import { sampleArtNames } from "./SampleDeckGuide.tsx";
import { useCardImages } from "../CardImages.tsx";
import { firstKnown, savedArt, savedArtNames } from "../../decks/deckArt.ts";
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
  /** The commanders' names, shown below the deck's; empty for a deck without one. */
  readonly commanders: readonly string[];
  /** The saved deck, null for a sample deck. */
  readonly saved: SavedDeck | null;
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
 * sample decks for Constructed. Favourites (phase 045) come first, in a group of their own; the sample decks are
 * grouped by play style (phase 084). On the start page and, from
 * phase 047, in the room.
 *
 * In the list each deck shows a small artwork (phase 086). Each deck carries Forge's colours as mana symbols. A native select shows only text, so this is a button with a list
 * of its own, with the keys of a native one (arrows, Home, End, Enter, Escape, typing a name). Forge is asked about
 * the shown deck at once, about the others when the list first opens. A colour filter stands above the list; the
 * chosen deck stays chosen when the filter hides it.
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
  const cardNames = useCardNames();
  const favourites = useFavourites();
  const fieldRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  /** Position of the open list; null = closed. */
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const [active, setActive] = useState(0);
  const [everOpened, setEverOpened] = useState(false);
  const [colorFilter, setColorFilter] = useState(NO_COLOR_FILTER);
  const open = position !== null;

  const allGroups = useMemo(() => {
    const withCommander = mode !== "constructed";
    const mine: DeckOption[] = saved
      .filter((d) => isCommanderDeck(d.text) === withCommander)
      .map((d) => ({
        value: `saved:${d.id}`,
        name: d.name || t("decks.unnamed"),
        text: d.text,
        commanders: withCommander ? parseDeckText(d.text).commander.map((c) => c.name) : [],
        saved: d,
      }));
    const styles = groupByStyle(withCommander ? [] : sampleDecks).map((g) => ({
      label: t("start.sampleDecksOf", { style: t(`samples.style.${g.style ?? "other"}`) }),
      options: g.items.map((d): DeckOption => ({
        value: `sample:${d.id}`,
        name: d.name,
        text: d.text,
        commanders: [],
        saved: null,
      })),
    }));
    const samples = styles.flatMap((g) => g.options);
    const isFavourite = (o: DeckOption) => favourites.has(o.value);
    return [
      { label: t("start.favourites"), options: [...mine, ...samples].filter(isFavourite) },
      { label: t("start.myDecks"), options: mine.filter((o) => !isFavourite(o)) },
      ...styles.map((g) => ({ ...g, options: g.options.filter((o) => !isFavourite(o)) })),
    ].filter((g) => g.options.length > 0);
  }, [saved, mode, favourites, t]);
  const allOptions = useMemo(() => allGroups.flatMap((g) => g.options), [allGroups]);
  const current = allOptions.find((o) => o.text === deck);

  const asked = useMemo(
    () =>
      (everOpened ? allOptions : allOptions.filter((o) => o === current))
        .filter((o) => o.text.length <= MAX_CHECK_CHARS)
        .map(checkable),
    [everOpened, allOptions, current],
  );
  const factsOf = useDeckFacts(asked, editor, connected, onSend);
  // As in My decks: without a connection there is no filter; a deck not answered yet is hidden while filtering.
  const passes = (option: DeckOption) => {
    if (!connected || colorFilter.colors === "") return true;
    const facts = factsOf(checkable(option));
    return facts !== undefined && matchesColors(facts.colors, colorFilter);
  };
  // Asked for only once the list has been opened, like the colours.
  const images = useCardImages();
  const sampleId = (o: DeckOption) => o.value.replace(/^sample:/, "");
  const artNames = useMemo(
    () =>
      everOpened && images.enabled
        ? allOptions.flatMap((o) =>
            o.saved ? savedArtNames(o.saved) : sampleArtNames(t, { id: sampleId(o), name: o.name }),
          )
        : [],
    [everOpened, images.enabled, allOptions, t],
  );
  const cards = useCardsByName(artNames);
  const { unknown } = useDeckLookup().editor;
  const artOf = (o: DeckOption): readonly string[] => {
    if (o.saved) return savedArt(o.saved, cards);
    const name = firstKnown(sampleArtNames(t, { id: sampleId(o), name: o.name }), cards, unknown);
    return name === null ? [] : [name];
  };
  const groups = allGroups
    .map((g) => ({ ...g, options: g.options.filter(passes) }))
    .filter((g) => g.options.length > 0);
  const options = groups.flatMap((g) => g.options);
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
    // The first deck brings the heading above it into view too.
    if (active === 0) list.scrollTop = 0;
    else if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    const bottom = option.offsetTop + option.offsetHeight;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [open, active, colorFilter]);

  const show = () => {
    if (fieldRef.current === null) return;
    setEverOpened(true);
    setActive(current === undefined ? 0 : Math.max(options.indexOf(current), 0));
    setPosition(listPosition(fieldRef.current.getBoundingClientRect()));
  };

  const changeFilter = (value: ColorFilterValue) => {
    // The open list keeps its size, so the colour buttons stay under the pointer.
    const box = popupRef.current?.getBoundingClientRect();
    if (box) setPosition((p) => p && { ...p, minWidth: box.width, minHeight: box.height });
    setColorFilter(value);
    setActive(0);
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
    } else if (e.key === "ArrowDown") setActive(Math.max(Math.min(active + 1, options.length - 1), 0));
    else if (e.key === "ArrowUp") setActive(Math.max(active - 1, 0));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(Math.max(options.length - 1, 0));
    else if (e.key === "Enter" || e.key === " ") pick(options[active]);
    else if (e.key === "Escape") setPosition(null);
    else return;
    e.preventDefault();
  };

  return (
    <div
      className="deck-select"
      // Tab goes from the field to the filter and back; the list closes when the focus leaves both.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPosition(null);
      }}
    >
      <button
        ref={fieldRef}
        type="button"
        role="combobox"
        className="input deck-select__field"
        aria-label={t("start.sampleDeck")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && active < options.length ? `${id}-${active}` : undefined}
        onClick={() => (open ? setPosition(null) : show())}
        onKeyDown={onKeyDown}
      >
        <span className="deck-select__name">{current?.name ?? t("start.sampleDeckChoose")}</span>
        {current && colorsOf(current)}
      </button>
      {position && (
        <div
          ref={popupRef}
          className={images.enabled ? "deck-select__popup deck-select__popup--arts" : "deck-select__popup"}
          style={position}
          // A click leaves the focus on the field, so its keys keep working.
          onMouseDown={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.preventDefault();
            fieldRef.current?.focus();
            setPosition(null);
          }}
        >
          <ColorFilter value={colorFilter} disabled={!connected} onChange={changeFilter} />
          <div
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={t("start.sampleDeck")}
            className="deck-select__list"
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
                      <span className="deck-select__name">
                        {option.name}
                        {option.commanders.length > 0 && (
                          <span className="muted small deck-select__commander">
                            {option.commanders.map(cardNames.of).join(" + ")}
                          </span>
                        )}
                      </span>
                      {colorsOf(option)}
                      <DeckArts names={artOf(option)} cards={cards} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {allOptions.length === 0 && (
            <p className="muted small deck-select__none" role="status">
              {t("start.deckNoneOwn")}
            </p>
          )}
          {options.length === 0 && allOptions.length > 0 && (
            <p className="muted small deck-select__none" role="status">
              {t("start.deckNoneMatch")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
