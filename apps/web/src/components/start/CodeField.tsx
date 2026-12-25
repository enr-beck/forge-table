/** Letters in an invite code. */
const CODE_LENGTH = 6;

export const isCode = (text: string) => text.trim().length === CODE_LENGTH;

/** The field for an invite code of a room or a draft. */
export function CodeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <label className="field field--inline">
      <span className="field__label">{label}</span>
      <input
        className="input start__code"
        value={value}
        maxLength={CODE_LENGTH}
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
      />
    </label>
  );
}
