import { useEffect, useId, useRef, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import type { DeckEditorState } from "../../game/reducer.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** The gateway refuses longer links (DeckLinks.MAX_LINK_LENGTH). */
const LINK_MAX_LENGTH = 500;

/** The link forms Forge's readers take (RemoteDecks.readerFor, each reader's DECK_URL); addresses, not UI text. */
const LINK_FORMS = [
  "moxfield.com/decks/…",
  "archidekt.com/decks/123…",
  "tappedout.net/mtg-decks/…",
  "mtggoldfish.com/deck/123…",
];

/**
 * Loads a deck from a link to Moxfield, Archidekt, TappedOut or MTGGoldfish (phase 075); the gateway fetches it with
 * Forge's readers. onDeck gets the deck's name on its page and its text list.
 */
export function DeckLinkField({
  editor,
  connected,
  onSend,
  onDeck,
}: {
  editor: DeckEditorState;
  connected: boolean;
  onSend: (message: ClientMessage) => void;
  onDeck: (name: string, text: string) => void;
}) {
  const t = useT();
  const id = useId();
  const [link, setLink] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  type Answer = DeckEditorState["link"];
  // The link asked for, and the answer that was there before (the same link may be asked for again).
  const [asked, setAsked] = useState<{ link: string; before: Answer } | null>(null);
  const [answer, setAnswer] = useState<Answer>(null);

  // Only the answer to the link asked here counts, not one for another field. Taken while rendering (React's way to
  // adjust state to new props), so it is taken once. A lost connection takes the answer with it.
  if (asked !== null && editor.link !== asked.before && editor.link?.link === asked.link) {
    setAsked(null);
    setAnswer(editor.link);
  } else if (asked !== null && !connected) {
    setAsked(null);
  }

  // The caller's onDeck may be a new function on every render; an answer is handed over only once.
  const done = useRef(onDeck);
  useEffect(() => {
    done.current = onDeck;
  }, [onDeck]);
  useEffect(() => {
    if (answer !== null && answer.deck !== null) done.current(answer.name ?? "", answer.deck);
  }, [answer]);

  const load = () => {
    const wanted = link.trim();
    if (wanted === "") return;
    setAnswer(null);
    setAsked({ link: wanted, before: editor.link });
    onSend({ type: "loadDeckLink", link: wanted });
  };

  return (
    <div className="deck-link">
      <label className="field__label" htmlFor={`${id}-link`}>
        {t("deckLink.label")}
      </label>
      <div className="deck-link__row">
        <input
          id={`${id}-link`}
          className="input"
          type="url"
          value={link}
          maxLength={LINK_MAX_LENGTH}
          placeholder="https://moxfield.com/decks/…"
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (connected && asked === null) load();
          }}
        />
        <button
          type="button"
          className="button"
          disabled={!connected || asked !== null || link.trim() === ""}
          onClick={load}
        >
          {t(asked === null ? "deckLink.load" : "deckLink.loading")}
        </button>
        <button
          type="button"
          className="button search-help__toggle"
          aria-label={t("deckLink.help")}
          title={t("deckLink.help")}
          aria-expanded={helpOpen}
          aria-controls={`${id}-help`}
          onClick={() => setHelpOpen((open) => !open)}
        >
          ?
        </button>
      </div>
      {helpOpen && (
        <div id={`${id}-help`} className="search-help deck-link__help">
          <p className="search-help__intro">{t("deckLink.hint")}</p>
          <ul>
            {LINK_FORMS.map((form) => (
              <li key={form}>
                <code>{form}</code>
              </li>
            ))}
          </ul>
          <p className="search-help__intro">{t("deckLink.hintDetails")}</p>
        </div>
      )}
      {answer !== null && answer.deck === null && (
        <p className="modal__error" role="alert">
          {t("deckLink.failed", { text: answer.problem ?? "" })}
        </p>
      )}
    </div>
  );
}
