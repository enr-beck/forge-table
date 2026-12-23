import { useMemo, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { sampleDecks, type SampleDeck } from "../../decks/sampleDecks.ts";
import { countCards, parseDeckText } from "../../decks/deckText.ts";
import { matchesColors, NO_COLOR_FILTER } from "../../decks/colorFilter.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { ColorFilter } from "./ColorFilter.tsx";
import { DeckColors, LegalFormats, WhyNotLegal } from "./DeckFacts.tsx";
import { DeckArts } from "./DeckArts.tsx";
import { useCardsByName, useDeckLookup } from "./DeckLookup.tsx";
import { sampleArtNames, SampleDeckGuide } from "./SampleDeckGuide.tsx";
import { useDeckFacts } from "./useDeckFacts.ts";
import { FavouriteStar } from "./FavouriteStar.tsx";
import { groupByStyle } from "../../decks/sampleStyles.ts";
import { DeckGroup } from "./DeckGroup.tsx";
import { useOpenGroups } from "./useOpenGroups.ts";
import { sampleKey, useFavourites } from "../../decks/favourites.ts";
import { firstKnown } from "../../decks/deckArt.ts";
import { useCardImages } from "../CardImages.tsx";
import { ModalHead } from "../dialogs/ModalHead.tsx";

/** Sample decks are checked under their own ids, so they never meet a saved deck's answer. */
export function sampleCheckable(deck: SampleDeck): { id: string; text: string } {
  return { id: `sample:${deck.id}`, text: deck.text };
}

/**
 * The sample decks from `decks/` in a dialog (phase 038): each with Forge's colours as mana symbols, the formats
 * Forge finds it legal in and why not in the others, filters by format and colour, and a button to copy it into
 * My decks. Each shows the artwork of a key card (phase 086). Favourites come first, the others in groups by play style (phase 084). Below the name: how to play the deck. Without a connection colours and formats are missing.
 */
export function SampleDeckBrowser({
  decks = sampleDecks,
  editor,
  connected,
  onSend,
  onPick,
  onShowCards,
  onClose,
}: {
  decks?: readonly SampleDeck[];
  editor: DeckEditorState;
  connected: boolean;
  onSend: (message: ClientMessage) => void;
  /** art = the card that stands for the deck, for the copy. */
  onPick: (deck: SampleDeck, art?: string) => void;
  /** Shows the deck's cards (phase 041). */
  onShowCards?: (deck: SampleDeck) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [format, setFormat] = useState("");
  const [colors, setColors] = useState(NO_COLOR_FILTER);
  const checkable = useMemo(() => decks.map(sampleCheckable), [decks]);
  const factsOf = useDeckFacts(checkable, editor, connected, onSend);
  const favourites = useFavourites();
  const filtering = connected && (format !== "" || colors.colors !== "");
  const filtered = filtering
    ? decks.filter((d) => {
        const facts = factsOf(sampleCheckable(d));
        return (
          facts !== undefined && (format === "" || facts.formats.includes(format)) && matchesColors(facts.colors, colors)
        );
      })
    : decks;
  const marked = filtered.filter((d) => favourites.has(sampleKey(d.id)));
  const groups = groupByStyle(filtered.filter((d) => !favourites.has(sampleKey(d.id))));
  const { isOpen, toggle } = useOpenGroups(filtering || groups.length === 1);

  const images = useCardImages();
  const cards = useCardsByName(images.enabled ? decks.flatMap((d) => sampleArtNames(t, d)) : []);
  const { unknown } = useDeckLookup().editor;

  const list = (items: readonly SampleDeck[]) => (
            <ul className="decks__list">
              {items.map((d) => {
                const facts = factsOf(sampleCheckable(d));
                const list = parseDeckText(d.text);
                const art = firstKnown(sampleArtNames(t, d), cards, unknown);
                return (
                  <li key={d.id} className="decks__item">
                    <DeckArts names={art === null ? [] : [art]} cards={cards} />
                    <div className="decks__item-info">
                      <span className="precons__name">
                        <FavouriteStar favourite={sampleKey(d.id)} name={d.name} />
                        <strong>{d.name}</strong>
                        {facts !== undefined && <DeckColors colors={facts.colors} />}
                      </span>
                      <span className="muted small">
                        {t("decks.counts", { main: countCards(list.main), side: countCards(list.sideboard) })}
                      </span>
                      <SampleDeckGuide id={d.id} />
                      {facts !== undefined && (
                        <>
                          <LegalFormats legal={facts.formats} target={null} />
                          <WhyNotLegal facts={facts} target={null} />
                        </>
                      )}
                    </div>
                    <div className="decks__item-actions">
                      <button type="button" className="button button--small button--primary" onClick={() => onPick(d, art ?? undefined)}>
                        {t("samples.copy")}
                      </button>
                      {onShowCards && (
                        <button type="button" className="button button--small" onClick={() => onShowCards(d)}>
                          {t("deckCards.show")}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
  );

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal precons" role="dialog" aria-modal="true" aria-labelledby="samples-title">
        <ModalHead
          id="samples-title"
          title={t("samples.title")}
          closeLabel={t("precons.close")}
          onClose={onClose}
        />
        <div className="precons__filters">
          <select
            className="input"
            aria-label={t("decks.filter")}
            value={format}
            disabled={!connected || editor.formats === null}
            onChange={(e) => setFormat(e.target.value)}
          >
            <option value="">{t("precons.allFormats")}</option>
            {(editor.formats ?? []).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <ColorFilter value={colors} disabled={!connected} onChange={setColors} />
        </div>
        {!connected && <p className="muted small">{t("decks.filterOffline")}</p>}
        <div className="choose-scroll">
          {filtered.length === 0 ? (
            <p className="muted">{t("samples.noneMatch")}</p>
          ) : (
            <>
              {marked.length > 0 && (
                <section className="deck-group">
                  <h3 className="deck-group__head">{t("start.favourites")}</h3>
                  {list(marked)}
                </section>
              )}
              {groups.map((group) => {
                const key = group.style ?? "other";
                return (
                  <DeckGroup
                    key={key}
                    title={t(`samples.style.${key}`)}
                    count={group.items.length}
                    open={isOpen(key)}
                    onToggle={() => toggle(key)}
                  >
                    {list(group.items)}
                  </DeckGroup>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
