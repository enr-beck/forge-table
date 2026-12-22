/** The part of a personal code that the gateway knows; the name in front of it is only there to recognise it. */
const SECRET_LENGTH = 12;

/** The gateway's code in groups of four, behind the player's name: "Enrico-K7QM-3XPD-9RTV". */
export function displayCode(name: string | null, secret: string): string {
  const groups = secret.match(/.{1,4}/g) ?? [];
  return [(name ?? "").replace(/[\s-]+/g, ""), ...groups].filter(Boolean).join("-");
}

/** The gateway's part of a code as somebody typed it (any case, with or without name and dashes), null if too short. */
export function secretOf(typed: string): string | null {
  const plain = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return plain.length < SECRET_LENGTH ? null : plain.slice(-SECRET_LENGTH);
}
