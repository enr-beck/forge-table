import { useId } from "react";
import { CARD_BACKS, type CardBackDesign } from "../game/cardBacks.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { CardBack } from "./Card.tsx";

/**
 * Setting "Card back" (phase 045): our designs, each as a small card. Radio buttons like the background styles, so
 * Tab and the arrow keys work by themselves.
 */
export function CardBackPicker({
  value,
  onChange,
}: {
  value: CardBackDesign;
  onChange: (design: CardBackDesign) => void;
}) {
  const t = useT();
  const name = useId();
  return (
    <fieldset className="card-back-picker">
      <legend className="bg-picker__title">{t("settings.cardBack")}</legend>
      {CARD_BACKS.map((design) => (
        <label key={design} className="card-back-picker__item">
          <input type="radio" name={name} value={design} checked={design === value} onChange={() => onChange(design)} />
          <span className="card card--back card-back-picker__card">
            <CardBack design={design} />
          </span>
          <span>{t(`settings.cardBack.${design}`)}</span>
        </label>
      ))}
    </fieldset>
  );
}
