import { useId, useState } from "react";
import type { ClientMessage } from "@forge-table/protocol";
import defaultDeck from "../../../../decks/red-aggro.txt?raw";
import { useT } from "../i18n/I18nContext.tsx";

const NAME_KEY = "forge-table.playerName";

/** Name, deck lists and the "play vs AI" button. Sends startVsAi; the gateway checks the decks. */
export function StartScreen({ connected, onStart }: { connected: boolean; onStart: (message: ClientMessage) => void }) {
  const t = useT();
  const id = useId();
  const [name, setName] = useState(() => readName());
  const [deck, setDeck] = useState(defaultDeck);
  const [useAiDeck, setUseAiDeck] = useState(false);
  const [aiDeck, setAiDeck] = useState("");

  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault();
        saveName(name);
        onStart({ type: "startVsAi", playerName: name, deck, aiDeck: useAiDeck ? aiDeck : null });
      }}
    >
      <h2>{t("start.heading")}</h2>
      <label className="field">
        <span className="field__label">{t("start.name")}</span>
        <input className="input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-deck`}>
          {t("start.deck")}
        </label>
        <textarea
          id={`${id}-deck`}
          className="input deck-input"
          rows={12}
          value={deck}
          aria-describedby={`${id}-deck-hint`}
          onChange={(e) => setDeck(e.target.value)}
        />
        <span id={`${id}-deck-hint`} className="muted">
          {t("start.deckHint")}
        </span>
      </div>
      <label className="field field--inline">
        <input type="checkbox" checked={useAiDeck} onChange={(e) => setUseAiDeck(e.target.checked)} />
        <span>{t("start.aiDeckToggle")}</span>
      </label>
      {useAiDeck ? (
        <label className="field">
          <span className="field__label">{t("start.aiDeck")}</span>
          <textarea className="input deck-input" rows={8} value={aiDeck} onChange={(e) => setAiDeck(e.target.value)} />
        </label>
      ) : (
        <p className="muted">{t("start.aiDeckDefault")}</p>
      )}
      <button type="submit" className="button button--primary button--large" disabled={!connected}>
        {t("start.play")}
      </button>
      {!connected && <p className="muted">{t("start.notConnected")}</p>}
    </form>
  );
}

function readName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return ""; // storage blocked: start empty
  }
}

function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // storage blocked: nothing to remember
  }
}
