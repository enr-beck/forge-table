import type { ReactNode } from "react";

/** The building blocks of the settings pages: a switch, a slider and a select, each with its explanation below. */

export function Switch({
  label,
  hint,
  on,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="settings__item">
      <label className="setting">
        <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {hint !== undefined && <p className="settings__hint">{hint}</p>}
    </div>
  );
}

export function Slider({
  label,
  hint,
  value,
  text,
  min = 0,
  max,
  step,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  /** The value as shown and read out, with its unit. */
  text: string;
  min?: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className="settings__item">
      <label className="setting">
        <span>{label}</span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={text}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="settings__value" aria-hidden="true">
          {text}
        </span>
      </label>
      {hint !== undefined && <p className="settings__hint">{hint}</p>}
    </div>
  );
}

export function Select<T extends string>({
  label,
  hint,
  value,
  options,
  disabled = false,
  onChange,
  children,
}: {
  label: string;
  hint?: string;
  value: T;
  options: readonly { readonly value: T; readonly label: string }[];
  disabled?: boolean;
  onChange: (value: T) => void;
  /** More controls between the select and its explanation. */
  children?: ReactNode;
}) {
  return (
    <div className="settings__item">
      <label className="lang">
        <span className="lang__label">{label}</span>
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const chosen = options.find((o) => o.value === e.target.value);
            if (chosen) onChange(chosen.value);
          }}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {children}
      {hint !== undefined && <p className="settings__hint">{hint}</p>}
    </div>
  );
}
