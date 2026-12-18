import type { CardState, ClientAction, GameState } from "@forge-table/protocol";
import type { ButtonsState, PromptState } from "../game/reducer.ts";
import { seats } from "../game/display.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { PlayerArea } from "./PlayerArea.tsx";
import { StackView } from "./StackView.tsx";
import { PromptBar } from "./PromptBar.tsx";

/** The whole table: opponent on top, stack and turn info in the middle, you at the bottom, prompt bar below. */
export function GameTable({
  game,
  prompt,
  buttons,
  onAction,
  onConcede,
}: {
  game: GameState;
  prompt: PromptState | null;
  buttons: ButtonsState | null;
  onAction: (action: ClientAction) => void;
  onConcede: () => void;
}) {
  const t = useT();
  const { me, opponent } = seats(game);
  const highlight = prompt?.cardId ?? null;
  const selectCard = (card: CardState) => onAction({ kind: "selectCard", cardId: card.id });
  const selectPlayer = (playerId: number) => onAction({ kind: "selectPlayer", playerId });
  const playerName = (id: number | null) => game.players.find((p) => p.id === id)?.name ?? null;
  const active = playerName(game.activePlayerId);
  const phase = game.phase === null ? null : t.optional(`phase.${game.phase}`, game.phase);

  return (
    <div className="table">
      {opponent && (
        <PlayerArea
          player={opponent}
          isYou={false}
          isActive={opponent.id === game.activePlayerId}
          highlightCardId={highlight}
          onSelectCard={selectCard}
          onSelectPlayer={selectPlayer}
        />
      )}
      <aside className="table__side">
        <div className="turn-info" aria-label="turn">
          <span className="turn-info__turn">{t("table.turn", { turn: game.turn })}</span>
          {phase && <span className="turn-info__phase">{phase}</span>}
          {active && (
            <span className="turn-info__active">
              {t("table.activePlayer", { name: game.activePlayerId === game.youId ? `${active} (${t("table.you")})` : active })}
            </span>
          )}
        </div>
        <StackView stack={game.stack} playerName={playerName} onSelectCard={(cardId) => onAction({ kind: "selectCard", cardId })} />
      </aside>
      {me && (
        <PlayerArea
          player={me}
          isYou
          isActive={me.id === game.activePlayerId}
          highlightCardId={highlight}
          onSelectCard={selectCard}
          onSelectPlayer={selectPlayer}
          onUseMana={(color) => onAction({ kind: "useMana", color })}
        />
      )}
      <PromptBar prompt={prompt} buttons={buttons} onAction={onAction} onConcede={onConcede} />
    </div>
  );
}
