import { useEffect, useMemo, useState } from "react";
import type { DraftCard, Precon } from "@forge-table/protocol";
import { colorSymbols, searchPrecons, SHOWN_PRECONS } from "../../decks/precons.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { matchesColors, NO_COLOR_FILTER } from "../../decks/colorFilter.ts";
import { useCardNames } from "../CardNames.tsx";
import { useCardImages } from "../CardImages.tsx";
import { ManaCost } from "../ManaCost.tsx";
import { CommanderLine, DeckFaceCards } from "./Commanders.tsx";
import { DeckArts } from "./DeckArts.tsx";
import { useCardsByName, useDeckLookup } from "./DeckLookup.tsx";
import { ColorFilter } from "./ColorFilter.tsx";
import { PreconGuide } from "./PreconGuide.tsx";
import { LegalFormats } from "./DeckFacts.tsx";
import { DeckGroup } from "./DeckGroup.tsx";
import { useSetSymbols } from "./useSetSymbols.ts";
import { useOpenGroups } from "./useOpenGroups.ts";
import { FavouriteStar } from "./FavouriteStar.tsx";
import { setSymbol } from "../../decks/setSymbols.ts";
import { firstKnown, guideCards } from "../../decks/deckArt.ts";
import { findGuide, loadPreconGuides, type Guides } from "../../decks/preconGuides.ts";
import { groupPrecons, type PreconGroup } from "../../decks/deckGroups.ts";
import { preconKey, useFavourites } from "../../decks/favourites.ts";
import { ModalHead } from "../dialogs/ModalHead.tsx";

/**
 * The preconstructed decks (phase 033) in a dialog: search in name, commander, set and description, filter by a format
 * Forge finds the deck legal in and by colours (phase 035), pick one. Favourites come first, the others in groups by
 * kind of product that open with a click, or all at once while searching (phase 084). Long groups grow with "Show
 * more". Each row shows name, set and year, commander, colours and formats; the picked row
 * also the card that stands for the deck (phase 086: the commander, or a key card of our guide; the other rows show its
 * artwork), Forge's description, our guide for a Commander deck (phase 044) and the action button. Everything else shown
 * comes from the gateway's list.
 */
export function PreconBrowser({
  precons,
  formats,
  title,
  action,
  onPick,
  onShowCards,
  onClose,
}: {
  /** null = the list is still on its way. */
  precons: readonly Precon[] | null;
  formats: readonly string[] | null;
  title: string;
  /** Label of the button on the picked deck, e.g. "Play this deck". */
  action: string;
  /** art = the card that stands for the deck, for a copy of it; undefined for the default (commander, unknown). */
  onPick: (precon: Precon, art?: string) => void;
  /** Shows the deck's cards (phase 041); without it the picked row has no such button. */
  onShowCards?: (precon: Precon) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState("");
  const [colors, setColors] = useState(NO_COLOR_FILTER);
  const [picked, setPicked] = useState<string | null>(null);
  /** Rows drawn at most per group (without an entry: SHOWN_PRECONS); empty again with every change of the filters. */
  const [limits, setLimits] = useState<Readonly<Record<string, number>>>({});
  const cardNames = useCardNames();
  const symbols = useSetSymbols();
  const favourites = useFavourites();
  const { keys } = favourites;
  const matches = useMemo(
    () =>
      searchPrecons(precons ?? [], query, format, cardNames.of).filter((p) => matchesColors(p.colors, colors)),
    [precons, query, format, colors, cardNames],
  );
  const marked = matches.filter((p) => keys.has(preconKey(p.id)));
  const groups = useMemo(
    () => groupPrecons(precons ?? [], matches.filter((p) => !keys.has(preconKey(p.id)))),
    [precons, matches, keys],
  );
  const { isOpen, toggle } = useOpenGroups(query.trim() !== "" || groups.length === 1);
  const limitOf = (key: string) => limits[key] ?? SHOWN_PRECONS;
  // The artworks of all rows drawn now, asked for together: one message, not one per row.
  const images = useCardImages();
  const { locale } = t;
  const [guides, setGuides] = useState<Guides>({});
  useEffect(() => {
    let current = true;
    loadPreconGuides(locale).then(
      (g) => current && setGuides(g),
      // The texts could not be loaded (connection lost): the decks without a commander have no artwork then.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [locale]);
  const { unknown } = useDeckLookup().editor;
  /** Commanders, or the cards that may stand for the deck, best first. */
  const faceNames = (p: Precon): readonly string[] => {
    if (p.commanders.length > 0) return p.commanders;
    const guide = findGuide(guides, p);
    return guide === null ? [] : guideCards(p.name, guide);
  };
  const drawn = [
    ...marked.slice(0, limitOf("favourites")),
    ...groups.flatMap((g) => (isOpen(g.key) ? g.decks.slice(0, limitOf(g.key)) : [])),
  ];
  const cards = useCardsByName(images.enabled ? drawn.flatMap(faceNames) : []);
  const faceOf = (p: Precon): readonly string[] => {
    if (p.commanders.length > 0) return p.commanders;
    const name = firstKnown(faceNames(p), cards, unknown);
    return name === null ? [] : [name];
  };
  const titleOf = (group: PreconGroup) =>
    group.year === undefined
      ? t(`precons.kind.${group.kind}`)
      : group.year === null
        ? t("precons.noYear")
        : String(group.year);
  const list = (key: string, decks: readonly Precon[]) => {
    const limit = limitOf(key);
    const next = Math.min(SHOWN_PRECONS, decks.length - limit);
    return (
      <>
        <ul className="decks__list">
          {decks.slice(0, limit).map((p) => (
            <PreconRow
              key={p.id}
              precon={p}
              cards={cards}
              face={faceOf(p)}
              symbol={setSymbol(symbols, p.set)}
              picked={picked === p.id}
              action={action}
              onSelect={() => setPicked(picked === p.id ? null : p.id)}
              onPick={() => onPick(p, p.commanders.length > 0 ? undefined : faceOf(p)[0])}
              {...(onShowCards && { onShowCards: () => onShowCards(p) })}
            />
          ))}
        </ul>
        {next > 0 && (
          <button
            type="button"
            className="button precons__more"
            onClick={() => setLimits({ ...limits, [key]: limit + SHOWN_PRECONS })}
          >
            {t("precons.more", { count: next })}
          </button>
        )}
      </>
    );
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal precons" role="dialog" aria-modal="true" aria-labelledby="precons-title">
        <ModalHead
          id="precons-title"
          title={title}
          closeLabel={t("precons.close")}
          onClose={onClose}
        />
        <div className="precons__filters">
          <input
            className="input"
            type="search"
            autoFocus
            aria-label={t("precons.search")}
            placeholder={t("precons.searchPlaceholder")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimits({});
            }}
          />
          <select
            className="input"
            aria-label={t("decks.filter")}
            value={format}
            disabled={formats === null}
            onChange={(e) => {
              setFormat(e.target.value);
              setLimits({});
            }}
          >
            <option value="">{t("precons.allFormats")}</option>
            {(formats ?? []).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <ColorFilter
            value={colors}
            onChange={(value) => {
              setColors(value);
              setLimits({});
            }}
          />
        </div>
        {precons === null ? (
          <p className="muted">{t("precons.loading")}</p>
        ) : (
          <>
            <p className="muted small" aria-live="polite">
              {t("precons.count", { count: matches.length })}
            </p>
            <div className="choose-scroll">
              {marked.length > 0 && (
                <section className="deck-group">
                  <h3 className="deck-group__head">{t("start.favourites")}</h3>
                  {list("favourites", marked)}
                </section>
              )}
              {groups.map((group) => (
                <DeckGroup
                  key={group.key}
                  title={titleOf(group)}
                  count={group.decks.length}
                  open={isOpen(group.key)}
                  onToggle={() => toggle(group.key)}
                >
                  {list(group.key, group.decks)}
                </DeckGroup>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PreconRow({
  precon,
  cards,
  face,
  symbol,
  picked,
  action,
  onSelect,
  onPick,
  onShowCards,
}: {
  precon: Precon;
  /** Forge's cards by lower-case name, for the artworks. */
  cards: Readonly<Record<string, DraftCard>>;
  /** Names of the cards that stand for the deck. */
  face: readonly string[];
  /** The set's symbol as a character of the font Keyrune, or null. */
  symbol: string | null;
  picked: boolean;
  action: string;
  onSelect: () => void;
  onPick: () => void;
  onShowCards?: () => void;
}) {
  const t = useT();
  const set = precon.setName ?? precon.set;
  const meta = [
    set === null ? t("precons.noSet") : set,
    precon.year === null ? null : String(precon.year),
    t(`precons.kindOne.${precon.kind}`),
    t("precons.cards", { count: precon.cards }),
  ].filter((part) => part !== null);
  return (
    <li className={`decks__item precons__item ${picked ? "precons__item--picked" : ""}`}>
      <div className="precons__row">
        <FavouriteStar favourite={preconKey(precon.id)} name={precon.name} />
        <button type="button" className="precons__select" aria-expanded={picked} onClick={onSelect}>
        <span className="precons__name">
          <strong>{precon.name}</strong>
          {precon.colors === "" ? (
            <span className="muted small">{t("precons.colorless")}</span>
          ) : (
            <ManaCost cost={colorSymbols(precon.colors)} />
          )}
        </span>
        <span className="muted small">
            {symbol !== null && (
              <span className="set-symbol" aria-hidden="true">
                {symbol}
              </span>
            )}
            {meta.join(" · ")}
          </span>
        </button>
      </div>
      {!picked && <DeckArts names={face} cards={cards} onClick={onSelect} />}
      <CommanderLine names={precon.commanders} />
      <LegalFormats legal={precon.formats} target={null} />
      {picked && (
        <div className="precons__picked">
          <div className="precons__details">
            <PreconGuide precon={precon} />
            <button type="button" className="button button--primary button--small" onClick={onPick}>
              {action}
            </button>
            {onShowCards && (
              <button type="button" className="button button--small" onClick={onShowCards}>
                {t("deckCards.show")}
              </button>
            )}
          </div>
          <DeckFaceCards names={face} />
        </div>
      )}
    </li>
  );
}
