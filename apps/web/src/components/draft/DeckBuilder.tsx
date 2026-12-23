import { useEffect, useRef, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckCheck, DraftInfo, DraftState } from "../../game/reducer.ts";
import { deckCount, LAND_COLORS, pickLogFileName, pickLogJson, poolOrder } from "../../game/draft.ts";
import { readStored, writeStored } from "../../net/storage.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { CardStacks } from "./CardStacks.tsx";
import { RatingSortSwitch, useDraftRatings } from "./DraftRatings.tsx";
import { CopyValue } from "./DraftScreen.tsx";
import { Standings } from "./Standings.tsx";

interface DeckDraft {
  readonly main: readonly number[];
  readonly lands: readonly number[];
}

const NO_LANDS = [0, 0, 0, 0, 0] as const;

/** The deck being built, kept per draft seat in this tab, so it survives a match and a reload. */
function deckKey(info: DraftInfo, seat: number): string {
  return `forge-table.draftDeck.${info.code}.${seat}`;
}

function loadDeck(key: string): DeckDraft {
  try {
    const raw = readStored("session", key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DeckDraft>;
      if (Array.isArray(parsed.main) && Array.isArray(parsed.lands) && parsed.lands.length === 5) {
        return { main: parsed.main.filter((n) => Number.isInteger(n)), lands: parsed.lands.map((n) => Number(n) || 0) };
      }
    }
  } catch {
    // broken entry: start over
  }
  return { main: [], lands: [...NO_LANDS] };
}

/**
 * After the draft: build a deck from your pool plus basic lands, then pick an opponent. The gateway
 * checks the deck with Forge's limited rules and starts the match; this view only collects the choice.
 */
export function DeckBuilder({
  draft,
  info,
  deckResult,
  onSend,
  onLeave,
}: {
  draft: DraftState;
  info: DraftInfo;
  deckResult: DeckCheck | null;
  onSend: (message: ClientMessage) => void;
  onLeave: () => void;
}) {
  const t = useT();
  const key = deckKey(info, draft.seat);
  const [deck, setDeck] = useState<DeckDraft>(() => loadDeck(key));
  useEffect(() => writeStored("session", key, JSON.stringify(deck)), [key, deck]);

  const pool = draft.pool;
  const main = new Set(deck.main.filter((i) => i < pool.length));
  const { sortByRating } = useDraftRatings();
  const sorted = poolOrder(pool, sortByRating);
  const count = deckCount(main, deck.lands);
  const me = info.seats.find((s) => s.seat === draft.seat);
  const toggle = (i: number) =>
    setDeck((d) => ({ ...d, main: d.main.includes(i) ? d.main.filter((x) => x !== i) : [...d.main, i] }));
  const setLand = (c: number, n: number) =>
    setDeck((d) => ({ ...d, lands: d.lands.map((v, i) => (i === c ? Math.max(0, Math.min(40, n)) : v)) }));

  // Forge's suggestion fills the land fields once per click; an old answer must not undo later changes
  // (this screen opens again after every match).
  const askedForLands = useRef(false);
  const suggestLands = () => {
    askedForLands.current = true;
    onSend({ type: "suggestLands", main: [...main] });
  };
  const suggested = draft.suggestedLands;
  useEffect(() => {
    if (suggested === null || !askedForLands.current) return;
    askedForLands.current = false;
    setDeck((d) => ({ ...d, lands: suggested.lands }));
  }, [suggested]);

  // The same for a whole deck; what was chosen before stays at hand until this screen closes.
  const askedForDeck = useRef(false);
  const [ownDeck, setOwnDeck] = useState<DeckDraft | null>(null);
  const suggestDeck = () => {
    askedForDeck.current = true;
    if (deck.main.length > 0) setOwnDeck((own) => own ?? deck);
    onSend({ type: "suggestDeck" });
  };
  const suggestedDeck = draft.suggestedDeck;
  useEffect(() => {
    if (suggestedDeck === null || !askedForDeck.current) return;
    askedForDeck.current = false;
    setDeck(() => ({ main: suggestedDeck.main, lands: suggestedDeck.lands }));
  }, [suggestedDeck]);
  const restoreOwnDeck = () => {
    if (ownDeck) setDeck(ownDeck);
    setOwnDeck(null);
  };

  const download = () => {
    if (!draft.log) return;
    const url = URL.createObjectURL(new Blob([pickLogJson(draft.log)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = pickLogFileName(draft.log);
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="draft deck-builder">
      <div className="draft__header">
        <h2>{t("draft.buildHeading")}</h2>
        <span className="muted">{info.setName}</span>
        {info.seed !== null && <CopyValue label={t("draft.seed")} value={info.seed} />}
        {info.format === "draft" && (
          <button type="button" className="button" disabled={!draft.log} onClick={download}>
            {t("draft.downloadLog")}
          </button>
        )}
      </div>

      <section aria-label={t("draft.main")}>
        <h3>{t("draft.mainCount", { n: count })}</h3>
        <p className="muted">{t("draft.buildHint")}</p>
        <div className="deck-builder__suggest">
          <button type="button" className="button" title={t("draft.suggestDeckHint")} onClick={suggestDeck}>
            {t("draft.suggestDeck")}
          </button>
          {ownDeck && (
            <button type="button" className="button" onClick={restoreOwnDeck}>
              {t("draft.restoreDeck")}
            </button>
          )}
        </div>
        <RatingSortSwitch />
        <CardStacks pool={pool} indices={sorted.filter((i) => main.has(i))} onClick={toggle} />
        <div className="deck-builder__lands">
          {LAND_COLORS.map((c, ci) => (
            <label key={c} className="field field--inline">
              <span className="field__label">{t(`draft.land.${c}`)}</span>
              <input
                className="input deck-builder__land"
                type="number"
                min={0}
                max={40}
                value={deck.lands[ci] ?? 0}
                onChange={(e) => setLand(ci, Number(e.target.value))}
              />
            </label>
          ))}
          <button
            type="button"
            className="button"
            disabled={main.size === 0}
            title={t("draft.suggestLandsHint")}
            onClick={suggestLands}
          >
            {t("draft.suggestLands")}
          </button>
        </div>
      </section>

      <section aria-label={t("draft.sideboard")}>
        <h3>{t("draft.sideboardCount", { n: pool.length - main.size })}</h3>
        <CardStacks pool={pool} indices={sorted.filter((i) => !main.has(i))} onClick={toggle} />
      </section>

      <div className="lobby__buttons">
        <button
          type="button"
          className="button button--primary"
          onClick={() => onSend({ type: "submitDraftDeck", main: [...main], lands: deck.lands })}
        >
          {t("draft.submitDeck")}
        </button>
        {deckResult && (
          <span className={deckResult.ok ? "muted" : "lobby__deck-error"} role={deckResult.ok ? "status" : "alert"}>
            {deckResult.ok
              ? t("lobby.deckOk", { n: deckResult.cardCount })
              : t("lobby.deckBad", { text: deckResult.text ?? "" })}
          </span>
        )}
      </div>

      <section aria-label={t("draft.opponents")}>
        <h3>{t("draft.opponents")}</h3>
        <p className="muted">{t(`draft.matchLength.${info.bestOf === 1 ? "1" : "3"}`)}</p>
        <ul className="lobby__seats">
          {info.seats
            .filter((s) => s.seat !== draft.seat && s.name !== null)
            .map((s) => {
              const wantsMe = s.opponent === draft.seat;
              const chosen = me?.opponent === s.seat;
              return (
                <li key={s.seat} className="lobby__seat">
                  <span className="lobby__seat-name">
                    {s.name}
                    {s.kind === "ai" && ` · ${t("lobby.ai")}`}
                  </span>
                  <span className="muted">
                    {s.kind === "human" && !s.connected
                      ? t("lobby.disconnected")
                      : wantsMe
                        ? t("draft.wantsYou")
                        : s.deckOk
                          ? t("lobby.deckChosen")
                          : t("lobby.choosingDeck")}
                  </span>
                  {chosen ? (
                    <button
                      type="button"
                      className="button"
                      onClick={() => onSend({ type: "chooseOpponent", seat: null })}
                    >
                      {t("draft.cancelChoice")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={!me?.deckOk || !s.deckOk || (s.kind === "human" && !s.connected)}
                      onClick={() => onSend({ type: "chooseOpponent", seat: s.seat })}
                    >
                      {wantsMe ? t("draft.accept") : t("draft.play")}
                    </button>
                  )}
                </li>
              );
            })}
        </ul>
        {me?.opponent !== null && me?.opponent !== undefined && (
          <p className="muted" role="status">
            {t("draft.waitingForOpponent", { name: info.seats.find((s) => s.seat === me.opponent)?.name ?? "" })}
          </p>
        )}
      </section>

      <Standings info={info} you={draft.seat} />

      <div className="lobby__buttons">
        <button type="button" className="button" onClick={onLeave}>
          {t("draft.leave")}
        </button>
      </div>
    </div>
  );
}
