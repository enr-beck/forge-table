/**
 * Finds Forge's texts for a choice between the modes of a card, whose options may be bare names ("Mardu" or
 * "Jeskai", Windcrag Siege). Only looks the option up in the card's text to show it; what a mode does is Forge's.
 */

/**
 * What the card's text says about a named mode, from its line "• Mardu — If a creature …" (the part after the
 * dash); null if it has no such line.
 */
export function modeText(cardText: string, label: string): string | null {
  const start = `• ${label} — `;
  const line = lines(cardText).find((l) => l.startsWith(start));
  return line?.slice(start.length) ?? null;
}

/** Whether the option is itself a mode as printed ("• Draw a card."), so the card's text would only repeat it. */
export function isPrintedMode(cardText: string, label: string): boolean {
  return lines(cardText).includes(`• ${label.trim()}`);
}

function lines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim());
}
