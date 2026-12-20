import { createContext, useContext } from "react";
import { cardBackDesign, type CardBackDesign } from "../game/cardBacks.ts";

/** Which design the hidden cards of a player show (phase 045); by Forge's player id, null = not known. */
export type CardBackOf = (playerId: number | null | undefined) => CardBackDesign;

const CardBacksContext = createContext<CardBackOf>(() => cardBackDesign(null));

export const CardBacksProvider = CardBacksContext.Provider;

export function useCardBackOf(): CardBackOf {
  return useContext(CardBacksContext);
}
