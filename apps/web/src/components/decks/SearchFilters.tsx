import type { ReactNode } from "react";
import { COLOR_LETTERS } from "../../decks/colorFilter.ts";
import {
  COLOR_MODES,
  KEYWORD_FILTERS,
  MANA_VALUES,
  RARITY_FILTERS,
  TYPE_FILTERS,
  parseSearch,
  setFilters,
  toggled,
  withColor,
  withColorMode,
  type ColorMode,
  type KeywordFilter,
  type SearchFilters as Filters,
} from "../../decks/searchFilters.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** Card.rarity's letter for the names and colours of the rarities. */
const RARITY_LETTERS = { common: "C", uncommon: "U", rare: "R", mythic: "M" } as const;

/**
 * The deck editor's filter bar (phase 077): buttons that write Forge's search shortcuts into the search text and show
 * the ones already in it, also those typed by hand. The search text is the only state, except for how colours are
 * meant while the text does not tell (colorMode).
 */
export function SearchFilters({
  id,
  query,
  colorMode,
  onQuery,
  onColorMode,
}: {
  id: string;
  query: string;
  colorMode: ColorMode;
  onQuery: (query: string) => void;
  onColorMode: (mode: ColorMode) => void;
}) {
  const t = useT();
  const { filters } = parseSearch(query);
  // A single "c:r" reads the same for "any" and "all", but is neither "exactly" nor "at most".
  const undecided = filters.colors !== "" && colorMode !== "all" ? "any" : colorMode;
  const mode = filters.colorMode ?? undecided;
  const change = (next: Filters) => onQuery(setFilters(query, next));
  const changeColors = (next: Filters, nextMode: ColorMode) => {
    onColorMode(nextMode);
    change(next);
  };

  return (
    <div id={id} className="search-filters" role="group" aria-label={t("decks.filters")}>
      <Row label={t("decks.colors")}>
        {COLOR_LETTERS.map((letter) => (
          <button
            key={letter}
            type="button"
            className={`mana-toggle mana-toggle--${letter.toLowerCase()}`}
            aria-pressed={filters.colors.includes(letter)}
            title={t(`decks.color.${letter}`)}
            onClick={() => changeColors(withColor(filters, letter, mode), mode)}
          >
            {letter}
          </button>
        ))}
        <button
          type="button"
          className="mana-toggle mana-toggle--m"
          aria-pressed={filters.multicolor}
          title={t("decks.color.M")}
          onClick={() => change({ ...filters, multicolor: !filters.multicolor })}
        >
          M
        </button>
        <select
          className="input search-filters__select"
          aria-label={t("decks.colorMode")}
          value={mode}
          onChange={(e) => {
            const next = COLOR_MODES.find((m) => m === e.target.value) ?? "any";
            changeColors(withColorMode(filters, next), next);
          }}
        >
          {COLOR_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`decks.colorMode.${m}`)}
            </option>
          ))}
        </select>
      </Row>
      <Row label={t("decks.searchHelp.mana")}>
        {MANA_VALUES.map((value) => (
          <Chip
            key={value}
            on={filters.mana.includes(value)}
            onClick={() => change({ ...filters, mana: toggled(filters.mana, value) })}
          >
            {value === MANA_VALUES.at(-1) ? `${value}+` : value}
          </Chip>
        ))}
      </Row>
      <Row label={t("decks.searchHelp.keyword")}>
        {filters.keywords.map((keyword) => (
          <Chip
            key={keyword}
            on
            onClick={() => change({ ...filters, keywords: toggled<KeywordFilter>(filters.keywords, keyword) })}
          >
            {t(`decks.filterKeyword.${keyword}`)}
          </Chip>
        ))}
        <select
          className="input search-filters__select"
          aria-label={t("decks.filterKeywordAdd")}
          value=""
          onChange={(e) => {
            const keyword = KEYWORD_FILTERS.find((k) => k === e.target.value);
            if (keyword) change({ ...filters, keywords: [...filters.keywords, keyword] });
          }}
        >
          <option value="">{t("decks.filterKeywordChoose")}</option>
          {KEYWORD_FILTERS.filter((keyword) => !filters.keywords.includes(keyword)).map((keyword) => (
            <option key={keyword} value={keyword}>
              {t(`decks.filterKeyword.${keyword}`)}
            </option>
          ))}
        </select>
      </Row>
      <Row label={t("decks.searchHelp.type")}>
        {TYPE_FILTERS.map((type) => (
          <Chip
            key={type}
            on={filters.types.includes(type)}
            onClick={() => change({ ...filters, types: toggled(filters.types, type) })}
          >
            {t(`decks.filterType.${type}`)}
          </Chip>
        ))}
      </Row>
      <Row label={t("decks.searchHelp.rarity")}>
        {RARITY_FILTERS.map((rarity) => (
          <Chip
            key={rarity}
            on={filters.rarities.includes(rarity)}
            onClick={() => change({ ...filters, rarities: toggled(filters.rarities, rarity) })}
          >
            <span className={`filter-chip__rarity filter-chip__rarity--${rarity}`} aria-hidden="true" />
            {t(`card.rarity.${RARITY_LETTERS[rarity]}`)}
          </Chip>
        ))}
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="search-filters__row" role="group" aria-label={label}>
      <span className="search-filters__label" aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="button button--small filter-chip" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}
