import { useCallback, useMemo, useReducer, useState } from "react";
import { PROTOCOL_VERSION, type ClientAction, type ClientMessage, type ServerMessage } from "@forge-table/protocol";
import { config } from "./config.ts";
import { initialState, reducer, type ConnectionStatus } from "./game/reducer.ts";
import { cardIndex, seats } from "./game/display.ts";
import { useGateway, type SocketFactory } from "./net/useGateway.ts";
import { LOCALES, type Locale } from "./i18n/index.ts";
import { LocaleProvider, useT } from "./i18n/I18nContext.tsx";
import { StartScreen } from "./components/StartScreen.tsx";
import { GameTable } from "./components/GameTable.tsx";
import { RequestDialog } from "./components/dialogs/RequestDialog.tsx";
import { ConcedeDialog, ConnectionLostDialog, GameOverDialog, Notices } from "./components/Overlays.tsx";

export function App({ initialLocale, createSocket }: { initialLocale: Locale; createSocket?: SocketFactory }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  return (
    <LocaleProvider value={locale}>
      <Shell locale={locale} onLocale={setLocale} {...(createSocket ? { createSocket } : {})} />
    </LocaleProvider>
  );
}

function Shell({
  locale,
  onLocale,
  createSocket,
}: {
  locale: Locale;
  onLocale: (l: Locale) => void;
  createSocket?: SocketFactory;
}) {
  const t = useT();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [confirmConcede, setConfirmConcede] = useState(false);

  const onMessage = useCallback((message: ServerMessage) => dispatch({ type: "server", message }), []);
  const onStatus = useCallback((status: ConnectionStatus) => dispatch({ type: "connection", status }), []);
  const gateway = useGateway({
    url: config.gatewayUrl,
    pingIntervalMs: config.pingIntervalMs,
    onMessage,
    onStatus,
    ...(createSocket ? { createSocket } : {}),
  });

  const send = (message: ClientMessage) => {
    if (!gateway.send(message)) return;
    if (message.type === "startVsAi") dispatch({ type: "gameRequested" });
    if (message.type === "reply") dispatch({ type: "replySent", requestId: message.requestId });
  };
  const act = (action: ClientAction) => send({ type: "action", action });
  const newGame = () => {
    setConfirmConcede(false);
    dispatch({ type: "reset" });
    gateway.reconnect(); // one game per connection on the gateway
  };

  const cards = useMemo(() => cardIndex(state.game), [state.game]);
  const youName = state.game ? (seats(state.game).me?.name ?? null) : null;

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-header__title">{t("app.title")}</h1>
        <span className={`conn conn--${state.connection}`} role="status">
          {t(`conn.${state.connection}`)}
        </span>
        <label className="lang">
          <span className="lang__label">{t("lang.label")}</span>
          <select value={locale} onChange={(e) => onLocale(e.target.value === "de" ? "de" : "en")}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {t(`lang.${l}`)}
              </option>
            ))}
          </select>
        </label>
      </header>

      <Notices notices={state.notices} onDismiss={(id) => dispatch({ type: "dismissNotice", id })} />

      <main className="app-main">
        {!state.gameRequested ? (
          <>
            <p className="muted">{t("app.tagline")}</p>
            <StartScreen connected={state.connection === "open"} onStart={send} />
            <p className="muted small">{t("app.protocol", { version: PROTOCOL_VERSION })}</p>
          </>
        ) : state.game ? (
          <GameTable
            game={state.game}
            prompt={state.prompt}
            buttons={state.buttons}
            onAction={act}
            onConcede={() => setConfirmConcede(true)}
          />
        ) : (
          <p className="muted">{t("table.waiting")}</p>
        )}
      </main>

      {state.request && !state.request.submitted && !state.gameOver && (
        <RequestDialog open={state.request} cards={cards} onSend={send} />
      )}
      {confirmConcede && !state.gameOver && (
        <ConcedeDialog
          onConfirm={() => {
            setConfirmConcede(false);
            act({ kind: "concede" });
          }}
          onBack={() => setConfirmConcede(false)}
        />
      )}
      {state.gameOver && <GameOverDialog winner={state.gameOver.winner} youName={youName} onNewGame={newGame} />}
      {state.connectionLost && !state.gameOver && <ConnectionLostDialog onBack={newGame} />}
    </div>
  );
}
