import { useMemo, useState } from "react";
import type { CardState, ChoiceOption, ChooseRequest } from "@forge-table/protocol";
import { useT, type Translator } from "../../i18n/I18nContext.tsx";
import { useCardNames, type CardNames } from "../CardNames.tsx";
import { OptionLabel, OptionPreview, type DialogProps } from "./RequestDialog.tsx";

/**
 * Pick between min and max options. With max 1 a click on an option answers directly;
 * otherwise options are toggled and confirmed. min/max come from the request (protocol), not from rules.
 */
/** From this many options on the dialog has a search field (e.g. "choose a land card name" lists every land). */
export const SEARCH_FROM = 15;
/** At most this many matches are drawn; the rest is found by typing more. */
export const SHOWN_MATCHES = 100;

export function ChooseDialog({ request, cards, onReply }: DialogProps<ChooseRequest>) {
  const t = useT();
  const names = useCardNames();
  const [selected, setSelected] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  // A list of card names comes with the format of your own deck: only its cards at first, the rest on demand.
  const [onlyFormat, setOnlyFormat] = useState(true);
  const searchable = request.options.length >= SEARCH_FROM;
  const inFormat = useMemo(
    () => (request.format && onlyFormat ? new Set(request.format.inFormat) : null),
    [request.format, onlyFormat],
  );
  const matches = useMemo(() => {
    const found = searchable
      ? searchOptions(request.options, cards, t, query, names)
      : request.options.map((_, i) => i);
    return inFormat ? found.filter((i) => inFormat.has(i)) : found;
  }, [searchable, request.options, cards, t, query, inFormat, names]);
  const shown = searchable ? matches.slice(0, SHOWN_MATCHES) : matches;
  const single = request.max === 1 && request.min === 1;
  const countOk = selected.length >= request.min && selected.length <= request.max;

  if (request.max === 0) {
    return <RevealList request={request} cards={cards} onReply={onReply} />;
  }

  const toggle = (index: number) => {
    if (single) {
      onReply({ kind: "indices", indices: [index] });
      return;
    }
    setSelected((s) => {
      if (s.includes(index)) return s.filter((i) => i !== index);
      if (request.max === 1) return [index];
      return s.length >= request.max ? s : [...s, index];
    });
  };

  const list = (
    <ul className="options">
      {shown.map((index) => {
        const option = request.options[index];
        if (option === undefined) return null;
        return (
          <li key={index}>
            <button
              type="button"
              className={`option ${selected.includes(index) ? "option--selected" : ""}`}
              aria-pressed={single ? undefined : selected.includes(index)}
              // Forge's "playable" test said no (cost, targets), see ChooseRequest.unplayable.
              disabled={request.unplayable.includes(index)}
              onClick={() => toggle(index)}
            >
              <OptionPreview option={option} cards={cards} />
              <span className="option__label">
                <OptionLabel option={option} cards={cards} cardName={request.format !== null} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {request.format && (
        <label className="choose-format">
          <input type="checkbox" checked={onlyFormat} onChange={(e) => setOnlyFormat(e.target.checked)} />
          {t("dialog.choose.onlyFormat", { format: request.format.name })}
        </label>
      )}
      {searchable ? (
        <>
          <input
            type="search"
            className="input"
            value={query}
            placeholder={t("dialog.choose.search")}
            aria-label={t("dialog.choose.search")}
            // A long list is opened to look for one name: start typing right away.
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />
          {/* Only the list scrolls; title, text, search field and buttons stay in place. */}
          <div className="choose-scroll">
            {list}
            {matches.length === 0 && <p className="muted">{t("dialog.choose.noMatches")}</p>}
            {matches.length > shown.length && (
              <p className="muted">{t("dialog.choose.more", { shown: shown.length, total: matches.length })}</p>
            )}
          </div>
        </>
      ) : (
        list
      )}
      {!single && (
        <div className="modal__buttons">
          <span className="muted">
            {t("dialog.choose.count", { n: selected.length, min: request.min, max: request.max })}
          </span>
          <button
            type="button"
            className="button button--primary"
            disabled={!countOk}
            onClick={() => onReply({ kind: "indices", indices: [...selected].sort((a, b) => a - b) })}
          >
            {t("dialog.submit")}
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Indices of the options whose shown name contains the query (case ignored), names that start with it first,
 * otherwise in Forge's order. With German card names the German and the English name both count. Only a filter for the eye: every index still means Forge's option.
 */
export function searchOptions(
  options: readonly ChoiceOption[],
  cards: ReadonlyMap<number, CardState>,
  t: Translator,
  query: string,
  names?: CardNames,
): number[] {
  const q = query.trim().toLocaleLowerCase();
  if (q === "") return options.map((_, i) => i);
  const starts: number[] = [];
  const contains: number[] = [];
  options.forEach((option, i) => {
    const name = optionText(option, cards, t);
    const texts = [name, ...(names?.german ? [names.of(name)] : [])].map((text) => text.toLocaleLowerCase());
    if (texts.some((text) => text.startsWith(q))) starts.push(i);
    else if (texts.some((text) => text.includes(q))) contains.push(i);
  });
  return [...starts, ...contains];
}

/** The text `OptionLabel` shows for an option. */
function optionText(option: ChoiceOption, cards: ReadonlyMap<number, CardState>, t: Translator): string {
  if (option.label !== null) return option.label;
  const card = option.ref?.kind === "card" ? cards.get(option.ref.id) : undefined;
  return card?.name ?? t("dialog.hiddenOption");
}

/**
 * Nothing to choose (max 0): Forge only shows cards, e.g. a revealed library card ("reveal").
 * The options are listed without selection; OK answers with no pick.
 */
/**
 * Forge marks the sections of a shown list with lines like "=== Main Deck ===" (PlayerControllerHuman
 * revealAISkipCards); drawn as a heading instead of an item. Returns the section name, or null for an item.
 */
export function sectionName(option: ChoiceOption): string | null {
  const match = option.ref === null ? /^===\s*(.+?)\s*===$/.exec(option.label ?? "") : null;
  return match?.[1] ?? null;
}

function RevealList({ request, cards, onReply }: DialogProps<ChooseRequest>) {
  const t = useT();
  return (
    <>
      <ul className="options">
        {request.options.map((option, index) => {
          const section = sectionName(option);
          return section !== null ? (
            <li key={index} className="reveal-heading">
              {section}
            </li>
          ) : (
            <li key={index} className="option option--static">
              <OptionPreview option={option} cards={cards} />
              <span className="option__label">
                <OptionLabel option={option} cards={cards} />
              </span>
            </li>
          );
        })}
      </ul>
      <div className="modal__buttons">
        <button
          type="button"
          className="button button--primary"
          onClick={() => onReply({ kind: "indices", indices: [] })}
        >
          {t("dialog.reveal.ok")}
        </button>
      </div>
    </>
  );
}
