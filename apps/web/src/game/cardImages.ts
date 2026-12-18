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

/** URL of an image id from the gateway. */
export function imageUrl(imageKey: string): string {
  return `${BASE}/img/${encodeURIComponent(imageKey)}`;
}

/** Image URL of a card, or null to draw a text card (hidden, face down, or no image known). */
export function cardImageUrl(card: Pick<CardState, "hidden" | "faceDown" | "imageKey">): string | null {
  if (card.hidden || card.faceDown || !card.imageKey) return null;
  return imageUrl(card.imageKey);
}
