import { COLOR_LETTERS, toggleColor, type ColorFilterValue } from "../../decks/colorFilter.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/** Colour buttons and an "exactly these colours" switch for a deck list (phase 035). */
export function ColorFilter({
  value,
  disabled = false,
  onChange,
}: {
  value: ColorFilterValue;
  disabled?: boolean;
  onChange: (value: ColorFilterValue) => void;
}) {
  const t = useT();
  return (
    <div className="color-filter">
      <div className="deck-editor__colors" role="group" aria-label={t("decks.colors")}>
        {COLOR_LETTERS.map((letter) => (
          <button
            key={letter}
            type="button"
            className={`mana-toggle mana-toggle--${letter.toLowerCase()}`}
            aria-pressed={value.colors.includes(letter)}
            title={t(`decks.color.${letter}`)}
            disabled={disabled}
            onClick={() => onChange({ ...value, colors: toggleColor(value.colors, letter) })}
          >
            {letter}
          </button>
        ))}
      </div>
      <label className="field field--inline">
        <input
          type="checkbox"
          checked={value.exact}
          disabled={disabled || value.colors === ""}
          onChange={(e) => onChange({ ...value, exact: e.target.checked })}
        />
        <span>{t("decks.colorsExact")}</span>
      </label>
    </div>
  );
}
