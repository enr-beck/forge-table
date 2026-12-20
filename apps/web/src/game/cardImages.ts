import type { CardState } from "@forge-table/protocol";
import { config } from "../config.ts";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Card images (phase 009). The gateway decides which image a card has (CardState.imageKey, from Forge);
 * the client only turns that id into the gateway's /img/ URL. No Scryfall URLs, no card logic here.
 */

/** localStorage key of the "Card images" setting ("on" / "off"; missing = on). */
export const CARD_IMAGES_KEY = "forge-table.cardImages";

export function loadCardImagesSetting(): boolean {
  return readStored("local", CARD_IMAGES_KEY) !== "off";
}

export function saveCardImagesSetting(on: boolean): void {
  writeStored("local", CARD_IMAGES_KEY, on ? "on" : "off");
}

/**
 * localStorage key of the "Standard card art" setting ("on" / "off"; missing = off). On: the gateway shows
 * a regular printing of each card instead of Secret Lair, promo or showcase versions (which printing that
 * is, Forge decides). Only the picture changes, not the card.
 */
export const STANDARD_ART_KEY = "forge-table.standardArt";

export function loadStandardArtSetting(): boolean {
  return readStored("local", STANDARD_ART_KEY) === "on";
}

export function saveStandardArtSetting(on: boolean): void {
  writeStored("local", STANDARD_ART_KEY, on ? "on" : "off");
}

/**
 * http(s) origin of the gateway, derived from its WebSocket URL (ws → http, wss → https), so images come
 * from the same server as the game – the page's own origin by default, the Vite proxy in development.
 */
export function imageBaseUrl(gatewayUrl: string): string {
  try {
    const u = new URL(gatewayUrl);
    const protocol = u.protocol === "wss:" ? "https:" : u.protocol === "ws:" ? "http:" : u.protocol;
    return `${protocol}//${u.host}`;
  } catch {
    return "";
  }
}

const BASE = imageBaseUrl(config.gatewayUrl);

/**
 * Bypasses the browser's cache of standard art: until phase 041 the gateway let browsers keep it for a year, some of
 * it the special version (fixed there). The gateway ignores the parameter. Raise it if that ever happens again.
 */
const STANDARD_ART_REVISION = 2;

/** URL of an image id from the gateway; standardArt asks for a regular printing of the same card. */
export function imageUrl(imageKey: string, standardArt = false): string {
  const query = standardArt ? `?art=standard&rev=${STANDARD_ART_REVISION}` : "";
  return `${BASE}/img/${encodeURIComponent(imageKey)}${query}`;
}

/** Image URL of a card, or null to draw a text card (hidden, face down, or no image known). */
export function cardImageUrl(
  card: Pick<CardState, "hidden" | "faceDown" | "imageKey">,
  standardArt = false,
): string | null {
  if (card.hidden || card.faceDown || !card.imageKey) return null;
  return imageUrl(card.imageKey, standardArt);
}
