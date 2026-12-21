import type { DiceRollState } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";

/** How long the dice stay on the table (ms): a short tumble, then the results. */
export const DICE_ROLL_MS = 3000;

/**
 * Dice Forge rolled (server message diceRoll, phase 056): each die tumbles and shows its result, with its number of
 * sides below. Forge does not say who rolled; the game log names the card. GameTable decides when it comes and goes.
 */
export function DiceRoll({ roll }: { roll: DiceRollState }) {
  const t = useT();
  return (
    <div className="chance-box dice-roll" role="status" aria-label={t("dice.title")}>
      <ul className="dice-roll__dice">
        {roll.dice.map((die, i) => (
          <li key={i} className="dice-roll__item">
            <span className="dice-roll__die" aria-label={t("dice.result", { sides: die.sides, result: die.result })}>
              {die.result}
            </span>
            <span className="dice-roll__sides" aria-hidden="true">
              {t("dice.sides", { sides: die.sides })}
            </span>
          </li>
        ))}
      </ul>
      <span className="chance-box__text">{t("dice.title")}</span>
    </div>
  );
}
