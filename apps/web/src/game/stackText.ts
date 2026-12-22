import type { CardState, StackItemState } from "@forge-table/protocol";
import { nameForms, splitCardMentions, type TextPiece } from "../decks/cardMentions.ts";
import { logText } from "./gameLog.ts";

/** Forge's ids after card names: "Grizzly Bears (57)". */
const CARD_ID = / \((\d+)\)/g;

/**
 * The name of a spell from the start of its text: "Shock (82) - Shock (82) deals …", "Grizzly Bears - Creature 2 / 2"
 * or just "Pithing Needle". A spell on the stack is in none of the zones the client knows, so only its text names it.
 * null for abilities (autoYield is only null for spells): their text starts with the ability itself.
 */
function spellName(item: StackItemState): string | null {
  if (item.autoYield !== null) return null;
  const text = logText(item.text);
  const end = text.indexOf(" - ");
  if (end > 0) return text.slice(0, end);
  return /[.:"]/.test(text) ? null : text.trim() || null;
}

/**
 * The text of a stack item for display: Forge's text without the card ids, split so that the card names in it can be
 * marked. Names come from the cards the text gives an id for, the item's source and targets (`cards` = the cards this
 * player can see) and the spells on the stack.
 */
export function stackPieces(
  item: StackItemState,
  stack: readonly StackItemState[],
  cards: ReadonlyMap<number, CardState>,
): TextPiece[] {
  const ids = [...item.text.matchAll(CARD_ID)].map((m) => Number(m[1]));
  if (item.sourceCardId !== null) ids.push(item.sourceCardId);
  for (const target of item.targets) if (target.kind === "card") ids.push(target.id);
  const names = ids.flatMap((id) => {
    const card = cards.get(id);
    return [card?.name, card?.otherFace?.name];
  });
  const known = [...names, ...stack.map(spellName)].filter((name): name is string => !!name);
  return splitCardMentions(logText(item.text), nameForms(known));
}
