import { useMemo } from "react";
import { RequestDialog } from "../components/dialogs/RequestDialog.tsx";
import { ConcedeDialog, DrawOfferDialog, GameOverDialog } from "../components/Overlays.tsx";
import { useSettings } from "../components/settings/useSettings.tsx";
import { answersOrderItself } from "../components/useAutoOrder.ts";
import { cardIndex } from "../game/display.ts";
import { drawOfferToAnswer } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import type { AppActions } from "./CurrentPage.tsx";
import { isTutorial, ownPlayer } from "./tableState.ts";
import type { Session } from "./useSession.ts";

/** The dialogs of a game: Forge's questions, conceding, draw offers and the end of the game. */
export function GameDialogs({
  session,
  actions,
  concedeOpen,
  onConcedeClosed,
}: {
  session: Session;
  actions: AppActions;
  concedeOpen: boolean;
  onConcedeClosed: () => void;
}) {
  const t = useT();
  const { auto } = useSettings().settings;
  const { state, act } = session;
  const cards = useMemo(() => cardIndex(state.game), [state.game]);
  const youName = ownPlayer(state)?.name ?? null;
  const puzzle = state.room?.puzzle ?? null;
  const scenario = state.room?.scenario ?? null;
  const tutorial = isTutorial(state);

  return (
    <>
      {state.request &&
        !state.request.submitted &&
        !answersOrderItself(auto.orderTriggers, state.request) &&
        (!state.gameOver || state.request.request.kind === "sideboard") && (
          <RequestDialog open={state.request} cards={cards} onSend={session.send} />
        )}
      {concedeOpen && !state.gameOver && (
        <ConcedeDialog
          onConfirm={() => {
            onConcedeClosed();
            act({ kind: "concede" });
          }}
          onBack={onConcedeClosed}
        />
      )}
      {state.game && !state.gameOver && drawOfferToAnswer(state.drawOffer, state.game.youId) && (
        <DrawOfferDialog
          offerer={state.game.players.find((p) => p.id === state.drawOffer?.offererId)?.name ?? ""}
          onAnswer={(accept) => act({ kind: "answerDraw", accept })}
        />
      )}
      {state.gameOver && (
        <GameOverDialog
          winner={state.gameOver.winner}
          boardLimit={state.boardLimit}
          youName={youName}
          onNewGame={actions.leave}
          note={
            tutorial && state.watching === null
              ? t(state.gameOver.winner === youName ? "tutorial.won" : "tutorial.lost")
              : null
          }
          {...(puzzle !== null &&
            youName !== null && {
              onRetry: () => {
                actions.leave();
                actions.startPuzzle(youName, puzzle.id);
              },
            })}
          {...(scenario !== null &&
            youName !== null && {
              onRetry: () => {
                actions.leave();
                actions.startScenario(youName, state.scenariosOffered ? scenario.name : null);
              },
            })}
          watching={state.watching !== null}
          backToDraft={state.draft !== null}
          match={state.gameOver.match}
          roomFinished={state.room?.phase === "finished"}
          nextGameSent={state.gameOver.nextGameSent}
          onNextGame={session.nextGame}
        />
      )}
    </>
  );
}
