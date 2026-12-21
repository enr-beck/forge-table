/**
 * Whether Forge's current text of a card (CardState.currentText) differs from its printed text (CardState.text),
 * phase 056: the card gained or lost abilities during the game. Forge writes both with the same line breaks when
 * nothing changed, so only line endings and spaces at the ends are evened out; null counts as no text (a card that
 * lost all its abilities has a current text of null).
 */
export function textChanged(printed: string | null, current: string | null): boolean {
  return normalise(current) !== normalise(printed);
}

function normalise(text: string | null): string {
  return (text ?? "").replace(/\r\n/g, "\n").trim();
}
