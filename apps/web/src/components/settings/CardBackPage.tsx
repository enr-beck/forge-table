import { useId } from "react";
import {
  CARD_BACK_FRAMES,
  CARD_BACK_SYMBOLS,
  CARD_BACK_TINTS,
  CARD_BACKS,
  drawnCardBack,
  type CardBackLook,
} from "../../game/cardBacks.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { CardBack } from "../CardBack.tsx";
import { useSettings } from "./useSettings.tsx";

/** Deck colours and name of the player, for "matching the deck" and the initial. */
interface Owner {
  colors: string;
  name: string | null;
}

/** Settings page "Card back" (phase 063): the back large and in table size, below it the parts to choose. */
export function CardBackPage({ owner }: { owner: Owner }) {
  const t = useT();
  const { settings, change } = useSettings();
  const { cardBack } = settings;
  const picker = <T extends string>(
    title: string,
    options: readonly T[],
    value: T,
    pick: (option: T) => PickerItem,
  ) => (
    <CardBackPicker
      title={title}
      items={options.map((option) => ({ id: option, checked: option === value, ...pick(option) }))}
      owner={owner}
      onChange={(look) => change("cardBack", look)}
    />
  );
  return (
    <div className="settings__wide card-back-page">
      <div className="card-back-page__preview" aria-hidden="true">
        {["large", "small"].map((size) => (
          <span key={size} className={`card card--back card-back-page__card--${size}`}>
            <CardBack back={drawnCardBack(cardBack, owner)} />
          </span>
        ))}
        <p className="settings__hint">{t("settings.cardBackHint")}</p>
      </div>
      <div className="card-back-page__choices">
        {picker(t("settings.cardBack.design"), CARD_BACKS, cardBack.design, (design) => ({
          look: { ...cardBack, design },
          label: t(`settings.cardBack.${design}`),
        }))}
        {picker(t("settings.cardBack.tint"), CARD_BACK_TINTS, cardBack.tint, (tint) => ({
          look: { ...cardBack, tint },
          label: t(`settings.cardBack.tint.${tint}`),
        }))}
        <p className="settings__hint">{t("settings.cardBack.tintHint")}</p>
        {picker(t("settings.cardBack.symbol"), CARD_BACK_SYMBOLS, cardBack.symbol, (symbol) => ({
          look: { ...cardBack, symbol },
          label: t(`settings.cardBack.symbol.${symbol}`),
        }))}
        {picker(t("settings.cardBack.frame"), CARD_BACK_FRAMES, cardBack.frame, (frame) => ({
          look: { ...cardBack, frame },
          label: t(`settings.cardBack.frame.${frame}`),
        }))}
      </div>
    </div>
  );
}

interface PickerItem {
  readonly look: CardBackLook;
  readonly label: string;
}

/**
 * One part of the back, each option as a small card with the other parts as chosen. Radio buttons like the background
 * styles, so Tab and the arrow keys work by themselves.
 */
function CardBackPicker({
  title,
  items,
  owner,
  onChange,
}: {
  title: string;
  items: readonly (PickerItem & { readonly id: string; readonly checked: boolean })[];
  owner: Owner;
  onChange: (look: CardBackLook) => void;
}) {
  const name = useId();
  return (
    <fieldset className="card-back-picker">
      <legend className="bg-picker__title">{title}</legend>
      {items.map(({ id, look, label, checked }) => (
        <label key={id} className="card-back-picker__item">
          <input type="radio" name={name} value={id} checked={checked} onChange={() => onChange(look)} />
          <span className="card card--back card-back-picker__card">
            <CardBack back={drawnCardBack(look, owner)} />
          </span>
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
