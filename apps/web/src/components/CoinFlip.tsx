import type { GameState } from "@forge-table/protocol";
import type { CoinFlipState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";

/** How long the coin stays on the table (ms): about one second of spinning, then the result. */
export const COIN_FLIP_MS = 3000;

/**
 * A coin flip Forge reports (server message coinFlip): the coin spins and lands on heads or tails, with who flipped
 * it below, or who won the toss for who goes first. GameTable decides when it comes and goes. Clicks go through it.
 */
export function CoinFlip({ flip, game }: { flip: CoinFlipState; game: GameState }) {
  const t = useT();
  const you = flip.playerId === game.youId;
  const name = game.players.find((p) => p.id === flip.playerId)?.name ?? "?";
  const side = t(flip.heads ? "coinFlip.heads" : "coinFlip.tails");
  const text = flip.startingToss
    ? you
      ? t("coinFlip.youWonToss")
      : t("coinFlip.wonToss", { name })
    : you
      ? t("coinFlip.youFlipped", { side })
      : t("coinFlip.flipped", { name, side });
  return (
    <div className="chance-box coin-flip" role="status">
      <div className={`coin-flip__coin coin-flip__coin--${flip.heads ? "heads" : "tails"}`} aria-hidden="true">
        <span className="coin-flip__face coin-flip__face--heads">{t("coinFlip.heads")}</span>
        <span className="coin-flip__face coin-flip__face--tails">{t("coinFlip.tails")}</span>
      </div>
      <span className="chance-box__text">{text}</span>
    </div>
  );
}
