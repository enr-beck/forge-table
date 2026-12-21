import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { DraftCard } from "@forge-table/protocol";
import { cardPieces, mentionNames } from "../../decks/cardMentions.ts";
import { cardImageUrl } from "../../game/cardImages.ts";
import { draftCardState } from "../../game/draft.ts";
import { useCardImages, type PreviewTarget } from "../CardImages.tsx";
import { useCardsByName, useDeckLookup } from "./DeckLookup.tsx";

/** What CardMentionText needs to show card names with the card. */
export interface DeckMentions {
  /** Names found without markup (mentionNames of the deck's list); empty = markup only. */
  readonly names: ReadonlyMap<string, string>;
  /** Without a connection names are shown as plain text: no card could be shown. */
  readonly connected: boolean;
  /** Forge's cards asked for so far, by lower-case name. */
  readonly cards: Readonly<Record<string, DraftCard>>;
  /** Names Forge does not know, lower-case: shown as plain text. */
  readonly unknown: Readonly<Record<string, true>>;
  /** Asks Forge for these cards (once each): called when the pointer first rests on a name of a text. */
  readonly request: (names: readonly string[]) => void;
}

const NO_NAMES: ReadonlyMap<string, string> = new Map();

/**
 * For CardMentionText: card names in markup, and with `deckText` also the deck's card names without markup (own
 * notes, Forge's descriptions; null/undefined = no such names). Forge is asked for the cards only on the first
 * hover, so a list of many guides costs nothing until then.
 */
export function useCardMentions(deckText?: string | null): DeckMentions {
  const { connected, editor } = useDeckLookup();
  const names = useMemo(() => (deckText ? mentionNames(deckText) : NO_NAMES), [deckText]);
  const [wanted, setWanted] = useState<readonly string[]>([]);
  const cards = useCardsByName(wanted);
  const request = useCallback(
    (more: readonly string[]) =>
      setWanted((w) => (more.every((n) => w.includes(n)) ? w : [...new Set([...w, ...more])])),
    [],
  );
  return { names, connected, cards, unknown: editor.unknown, request };
}

/**
 * A deck guide or note with its card names marked (markup, see cardMentions.ts, and the names of useCardMentions):
 * hovering, focusing or tapping a name opens the usual large card preview. Without mentions or a connection the
 * names are plain text; so are names Forge does not know, once it has said so.
 */
export function CardMentionText({ text, mentions }: { text: string; mentions?: DeckMentions | undefined }) {
  const names = mentions?.names ?? NO_NAMES;
  const pieces = useMemo(() => cardPieces(text, names), [text, names]);
  const all = useMemo(() => [...new Set(pieces.flatMap((p) => (typeof p === "string" ? [] : [p.name])))], [pieces]);
  const request = mentions?.request;
  const wanted = useCallback(() => request?.(all), [request, all]);
  return (
    <>
      {pieces.map((piece, i) => {
        if (typeof piece === "string") return piece;
        const key = piece.name.toLowerCase();
        if (mentions === undefined || !mentions.connected || mentions.unknown[key]) return piece.text;
        return <CardMention key={i} text={piece.text} card={mentions.cards[key]} onWanted={wanted} />;
      })}
    </>
  );
}

/** One marked name. The card may still be on its way: the preview then opens when it arrives, if still wanted. */
function CardMention({ text, card, onWanted }: { text: string; card: DraftCard | undefined; onWanted: () => void }) {
  const images = useCardImages();
  const target = useMemo<PreviewTarget | null>(() => {
    if (card === undefined) return null;
    const state = draftCardState(card, 0);
    return { url: cardImageUrl(state, images.standardArt), card: state };
  }, [card, images.standardArt]);
  // As on the table's cards (Card.tsx): after a click the preview waits until the pointer moves.
  const waitsForMove = useRef(false);
  /** The preview was asked for while the card was still unknown; x = pointer position (none for focus). */
  const pending = useRef<{ x?: number } | null>(null);
  useEffect(() => {
    if (pending.current === null || target === null) return;
    images.preview(target, pending.current.x);
    pending.current = null;
  }, [target, images]);
  const open = (x?: number) => {
    if (target !== null) {
      images.preview(target, x);
      return;
    }
    onWanted();
    pending.current = x === undefined ? {} : { x };
  };
  const close = () => {
    pending.current = null;
    images.preview(null);
  };
  /** Like images.hover: false = the pointer still rests where a click left it, wait for it to move. */
  const hover = (e: MouseEvent) => {
    if (target !== null) return images.hover(target, e);
    open(e.clientX);
    return true;
  };
  return (
    <span
      className="card-mention"
      tabIndex={0}
      onMouseEnter={(e) => {
        waitsForMove.current = !hover(e);
      }}
      onMouseMove={(e) => {
        if (waitsForMove.current) waitsForMove.current = !hover(e);
      }}
      onMouseLeave={() => {
        waitsForMove.current = false;
        close();
      }}
      onFocus={() => open()}
      onBlur={close}
      onClick={(e) => open(e.clientX)}
    >
      {text}
    </span>
  );
}
