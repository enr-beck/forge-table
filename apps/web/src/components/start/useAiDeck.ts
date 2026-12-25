import { useState } from "react";
import type { GameMode, Precon } from "@forge-table/protocol";
import type { SavedDeck } from "../../decks/deckStore.ts";
import { isCommanderDeck } from "../../decks/deckText.ts";
import { preconKey, randomItem, useFavourites } from "../../decks/favourites.ts";
import { randomPrecon } from "../../decks/precons.ts";
import { randomSampleDeck, sampleDecks } from "../../decks/sampleDecks.ts";
import { commanderFormat, hasFixedDeck } from "../decks/modePrecons.ts";

/**
 * Where the AI's deck comes from: the gateway's default, a random sample deck, the player's text, one of Forge's
 * precons picked by the player, a random precon legal in a chosen format (phase 033), or one of the player's
 * favourites at random (phase 045).
 */
export type AiDeckSource = "default" | "random" | "own" | "precon" | "randomPrecon" | "favourite";

/** A deck to draw from: its text, or a precon whose text still has to be fetched. */
type DrawnDeck = { readonly text: string } | { readonly preconId: string };

/** The choice of the AI's deck on the start page. A random deck is drawn per game and not shown: it stays a surprise. */
export function useAiDeck({
  mode,
  savedDecks,
  modePrecons,
  fetchText,
  onMissing,
}: {
  mode: GameMode;
  savedDecks: readonly SavedDeck[];
  /** Forge's precons for the mode; null = not here yet. */
  modePrecons: readonly Precon[] | null;
  fetchText: (id: string, done: (text: string | null) => void) => void;
  /** The gateway does not know the drawn precon. */
  onMissing: () => void;
}) {
  const [source, setSource] = useState<AiDeckSource>("default");
  const [text, setText] = useState("");
  const [precon, setPrecon] = useState<Precon | null>(null);
  const [preconFormat, setPreconFormat] = useState("");
  /** A precon was drawn and its text is on its way: the game starts when it arrives. */
  const [drawing, setDrawing] = useState(false);
  const favourites = useFavourites();

  /** Forge builds everybody's deck (Momir Basic, MoJhoSto): nothing to choose. */
  const fixed = hasFixedDeck(mode);
  const modeFormat = commanderFormat(mode);
  /** In the modes with a commander the random deck is one Forge finds legal there; no other format to choose. */
  const randomFormat = modeFormat ?? preconFormat;
  const randomCount =
    modePrecons === null
      ? null
      : randomFormat === ""
        ? modePrecons.length
        : modePrecons.filter((p) => p.formats.includes(randomFormat)).length;
  /** The favourites that fit the mode: own decks and sample decks as in DeckSelect, Forge's precons as in modePrecons. */
  const favouritePool: readonly DrawnDeck[] = [
    ...savedDecks
      .filter((d) => favourites.has(`saved:${d.id}`) && isCommanderDeck(d.text) === (modeFormat !== null))
      .map((d) => ({ text: d.text })),
    ...(modeFormat !== null ? [] : sampleDecks)
      .filter((d) => favourites.has(`sample:${d.id}`))
      .map((d) => ({ text: d.text })),
    ...(modePrecons ?? []).filter((p) => favourites.has(preconKey(p.id))).map((p) => ({ preconId: p.id })),
  ];

  /** The chosen source cannot give a deck (yet). */
  const unavailable =
    !fixed &&
    ((source === "favourite" && (favouritePool.length === 0 || drawing)) ||
      (source === "precon" && precon === null) ||
      (source === "randomPrecon" && (randomCount === null || randomCount === 0 || drawing)));

  /** Hands the deck for the next game to `play`, null = the gateway chooses; a drawn precon is fetched first. */
  const draw = (play: (deck: string | null) => void) => {
    const playDrawn = (deck: DrawnDeck | null | undefined) => {
      if (!deck) return;
      if ("text" in deck) {
        play(deck.text);
        return;
      }
      setDrawing(true);
      fetchText(deck.preconId, (fetched) => {
        setDrawing(false);
        if (fetched === null) onMissing();
        else play(fetched);
      });
    };
    if (fixed) {
      play(null);
      return;
    }
    switch (source) {
      case "default":
        play(null);
        break;
      case "random":
        play(modeFormat !== null ? null : (randomSampleDeck()?.text ?? null));
        break;
      case "own":
      case "precon":
        play(text);
        break;
      case "randomPrecon": {
        const drawn = randomPrecon(modePrecons ?? [], randomFormat);
        playDrawn(drawn && { preconId: drawn.id });
        break;
      }
      case "favourite":
        playDrawn(randomItem(favouritePool));
        break;
    }
  };

  return {
    fixed,
    modeFormat,
    source,
    setSource,
    text,
    setText,
    precon,
    /** The player picked this precon for the AI, and its text is here. */
    takePrecon: (picked: Precon, pickedText: string) => {
      setPrecon(picked);
      setText(pickedText);
    },
    preconFormat,
    setPreconFormat,
    randomFormat,
    /** Precons a random one is drawn from; null = the list is not here yet. */
    randomCount,
    favouriteCount: favouritePool.length,
    unavailable,
    draw,
  };
}

export type AiDeck = ReturnType<typeof useAiDeck>;
