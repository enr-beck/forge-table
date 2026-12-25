/** Chooses one of Forge's formats, or none ("") under the name `none`. A value Forge does not list stays visible. */
export function FormatSelect({
  formats,
  value,
  none,
  label,
  disabled = false,
  onChange,
}: {
  /** null = not known yet. */
  formats: readonly string[] | null;
  value: string;
  none: string;
  /** For a select without a visible label beside it. */
  label?: string;
  disabled?: boolean;
  onChange: (format: string) => void;
}) {
  const unlisted = value !== "" && formats !== null && !formats.includes(value);
  return (
    <select
      className="input"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{none}</option>
      {[...(formats ?? []), ...(unlisted ? [value] : [])].map((f) => (
        <option key={f} value={f}>
          {f}
        </option>
      ))}
    </select>
  );
}
