import { mkdirSync, rmdirSync, writeFileSync } from "node:fs";
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { answerFirst, openStart, QUESTION, shot } from "./table";

/**
 * Helpers for scenes that start from a fixed board (Forge's puzzle format): "human" is Alex, who creates the room, "ai"
 * is Sam. Used by doc-images.ts and website-images.ts.
 */

const STATE = process.env.FT_START_STATE ?? "";
// All games read the same state file, so only one scene at a time may write it and start its game.
const LOCK = STATE + ".lock";

export const many = (n: number, ...cards: string[]) =>
  Array.from({ length: n }, (_, i) => cards[i % cards.length]).join(";");
/** Writes the board of the next game and takes the lock, which duel() releases once the game has started. */
export async function state(lines: Record<string, string | number>) {
  for (;;) {
    try {
      mkdirSync(LOCK);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  writeFileSync(
    STATE,
    Object.entries(lines)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") + "\n",
  );
}
export type Settings = Record<string, string>;
export async function newPage(browser: Browser, settings: Settings, scale = 1): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: scale,
    locale: "en-US",
  });
  await context.addInitScript((s) => {
    for (const [k, v] of Object.entries({ season: "off", ...s }))
      // the same picture in winter and summer
      if (localStorage.getItem(`forge-table.${k}`) === null) localStorage.setItem(`forge-table.${k}`, v);
  }, settings);
  return context.newPage();
}
/** Alex and Sam start a game in their own room, with the board from state(). */
export async function duel(browser: Browser, alexDeck: string, samDeck: string, settings: Settings = {}, scale = 1) {
  const alex = await newPage(browser, { autoPass: "off", autoEndMain: "off", standardArt: "on", ...settings }, scale);
  const sam = await newPage(browser, {
    autoPass: "off",
    autoEndMain: "off",
    cardBack: "woodblock",
    phaseStops: JSON.stringify({ ownTurn: ["MAIN1", "COMBAT_DECLARE_BLOCKERS", "MAIN2"], opponentTurn: [] }),
  });
  try {
    await openStart(alex, "Alex", alexDeck);
    await alex.getByRole("button", { name: "Create room" }).click();
    const code = alex.getByLabel("Invite code", { exact: true });
    await expect(code).toHaveText(/^[A-HJ-NP-Z2-9]{6}$/);
    await openStart(sam, "Sam", samDeck);
    await sam.getByLabel("Invite code").fill((await code.textContent()) ?? "");
    await sam.getByRole("button", { name: "Join", exact: true }).click();
    for (const p of [alex, sam]) await expect(p.getByText(/Deck accepted/)).toBeVisible();
    for (const p of [alex, sam]) await p.getByRole("button", { name: "Ready" }).click();
    for (const p of [alex, sam]) await expect(p.getByText(/^Turn \d+$/)).toBeVisible();
  } finally {
    rmdirSync(LOCK);
  }
  return { alex, sam };
}
export const side = (p: Page, s: "you" | "opponent") => p.locator(`.player-area--${s}`);
export const card = (root: Locator | Page, name: string) =>
  root.locator(`[data-card-id][aria-label*="${name}"]`).first();
export const prompt = async (p: Page) => (await p.locator(".prompt-bar").innerText()).replace(/\s+/g, " ");
export const ok = (p: Page) =>
  p.locator(".prompt-bar__buttons button.button--primary:enabled").first().click({ timeout: 700 });
export async function until(p: Page, text: RegExp, step?: () => Promise<unknown>) {
  for (let i = 0; i < 25; i++) {
    if (text.test(await prompt(p))) return;
    await step?.();
    await p.waitForTimeout(400);
  }
  await shot(p, "stuck");
  throw new Error(`no ${text}: ${await prompt(p)}`);
}
/** Sam attacks with the named creatures; afterwards Alex is asked for blockers. */
export async function attack(alex: Page, sam: Page, names: string[]) {
  await until(sam, /attack/i, () => ok(sam).catch(() => undefined));
  for (const n of names) {
    await card(side(sam, "you"), n).click();
    await sam.waitForTimeout(400);
  }
  await ok(sam);
  await until(alex, /block/i, async () => {
    if (!/waiting/i.test(await prompt(sam))) await answerFirst(sam);
    if (!/waiting|block/i.test(await prompt(alex))) await ok(alex).catch(() => undefined);
  });
}
export async function block(alex: Page, pairs: [string, string][]) {
  for (const [attacker, blocker] of pairs) {
    await card(side(alex, "opponent"), attacker).click();
    await alex.waitForTimeout(300);
    await card(side(alex, "you"), blocker).click();
    await alex.waitForTimeout(400);
  }
}
export async function photo(p: Page, name: string) {
  await p.mouse.move(720, 440);
  await p.waitForTimeout(2500); // images, life changes and arrows settle
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => undefined))));
  await shot(p, name);
}

/** Forge's view shows the turn number of the state file only after a turn change: pass the turn once. */
export async function nextTurn(from: Page, to: Page, n: number) {
  const on = (p: Page) => p.getByText(`Turn ${String(n)}`, { exact: true }).isVisible();
  for (let i = 0; i < 40; i++) {
    if (
      (await on(to)) &&
      /^(You have|.*)priority/i.test(await prompt(to)) &&
      /Main phase 1/.test(await to.locator("header").first().innerText())
    )
      return;
    if (!(await on(from))) {
      const end = from.getByRole("button", { name: "End Turn" });
      if ((await end.count()) && (await end.isEnabled({ timeout: 300 }).catch(() => false)))
        await end.click({ timeout: 1000 }).catch(() => undefined);
      else if (!/waiting/i.test(await prompt(from))) await answerFirst(from);
      if (!/waiting/i.test(await prompt(to))) await ok(to).catch(() => undefined);
    }
    await to.waitForTimeout(300);
  }
  await shot(to, "stuck");
  throw new Error("turn not passed: " + (await prompt(from)) + " / " + (await prompt(to)));
}
/** Items on the stack. */
export async function stackItems(p: Page): Promise<number> {
  return p.locator(".stack__item").count();
}
/** Casts a hand card at a target; stops with the spell on the stack. */
export async function cast(p: Page, name: string, target?: Locator) {
  await card(p.locator(".hand").last(), name).click();
  if (target) {
    await until(p, /target/i, async () => {
      // Still at "You have priority": the click came too early. OK would pass here, so click the card again.
      if (/priority/i.test(await prompt(p)) && !(await p.locator(QUESTION).count())) {
        const again = card(p.locator(".hand").last(), name);
        await again.click({ timeout: 700 }).catch(() => undefined); // or the card has just left the hand
      } else await answerFirst(p);
    });
    await target.click();
  }
  for (let i = 0; i < 15; i++) {
    if ((await stackItems(p)) && /priority/i.test(await prompt(p))) return;
    await p.waitForTimeout(400);
    if (!/priority|waiting/i.test(await prompt(p))) await answerFirst(p);
  }
  throw new Error(`${name} is not on the stack: ${await prompt(p)}`);
}

/** Mouse into a corner, so that no card shows its large preview in the picture. */
export async function still(p: Page) {
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await p.mouse.move(2, 890);
  await p.waitForTimeout(500);
}
