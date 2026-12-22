import { createContext, useContext } from "react";
import { DEFAULT_BACK_LOOK, drawnCardBack, type DrawnCardBack } from "../game/cardBacks.ts";

/** Which back the hidden cards of a player show (phase 045); by Forge's player id, null = not known. */
export type CardBackOf = (playerId: number | null | undefined) => DrawnCardBack;

const DEFAULT_BACK = drawnCardBack(DEFAULT_BACK_LOOK, { colors: "", name: null });
const CardBacksContext = createContext<CardBackOf>(() => DEFAULT_BACK);

export const CardBacksProvider = CardBacksContext.Provider;

export function useCardBackOf(): CardBackOf {
  return useContext(CardBacksContext);
}
