import { readFileSync, writeFileSync } from "node:fs";
import { expect, type Browser, type Page } from "@playwright/test";

/** Helpers for temporary browser scenes (.claude/skills/browser-check). English client only. */

/** A sample deck as text, e.g. "izzet-spells-control" or "backup/red-aggro". */
export function deck(name: string): string {
  return readFileSync(new URL(`../../../decks/${name}.txt`, import.meta.url), "utf8");
}

/** Opens the start page with name and, if given, deck (text list). */
export async function openStart(page: Page, name: string, deckText?: string): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
  await page.getByLabel("Your name").fill(name);
  if (deckText !== undefined) {
    // The list is folded away under the deck choice (phase 055).
    await page.getByText("Show and edit the list").click();
    await page.getByLabel("Your deck (text list)").fill(deckText);
  }
}

/** One player against the AI, up to the visible game table. */
export async function startVsAi(page: Page, decks: { own?: string; ai?: string } = {}): Promise<void> {
  await openStart(page, "Alex", decks.own);
  if (decks.ai !== undefined) {
    await page.getByLabel("The AI plays").selectOption({ label: "a deck I choose" });
    await page.getByLabel("AI deck (text list)").fill(decks.ai);
  }
  await page.getByRole("button", { name: "Play vs AI" }).click();
  await expect(page.getByText(/^Turn \d+$/)).toBeVisible();
}

/** Two players in separate browsers, up to the visible game table. */
export async function startTwoPlayers(
  browser: Browser,
  decks: { alex?: string; sam?: string } = {},
): Promise<{ alex: Page; sam: Page }> {
  const alex = await (await browser.newContext()).newPage();
  const sam = await (await browser.newContext()).newPage();
  await openStart(alex, "Alex", decks.alex);
  await alex.getByRole("button", { name: "Create room" }).click();
  const code = alex.getByLabel("Invite code", { exact: true });
  await expect(code).toHaveText(/^[A-HJ-NP-Z2-9]{6}$/);
  await openStart(sam, "Sam", decks.sam);
  await sam.getByLabel("Invite code").fill((await code.textContent()) ?? "");
  await sam.getByRole("button", { name: "Join", exact: true }).click();
  for (const page of [alex, sam]) await expect(page.getByText(/Deck accepted/)).toBeVisible();
  for (const page of [alex, sam]) await page.getByRole("button", { name: "Ready" }).click();
  for (const page of [alex, sam]) await expect(page.getByText(/^Turn \d+$/)).toBeVisible();
  return { alex, sam };
}

/** An open question of Forge: a dialog, or the menu at a card ("which ability?", e.g. two additional costs). */
export const QUESTION = '[role="dialog"], [role="menu"]';

/**
 * Answers what Forge asks, the simplest way: confirm if possible, else choose the first offered card,
 * player or menu entry, else the first other button (usually Cancel).
 */
export async function answerFirst(page: Page): Promise<void> {
  const dialog = page.locator(QUESTION);
  const prompt = page.locator(".prompt-bar__buttons");
  const inDialog = [dialog.locator("button.button--primary:enabled"), dialog.locator("button:enabled")];
  const atTable = [
    prompt.locator("button.button--primary:enabled"),
    page.locator('[data-mark="selectable"]'),
    prompt.locator("button:enabled"),
  ];
  for (const choice of (await dialog.count()) > 0 ? inDialog : atTable) {
    if ((await choice.count()) > 0) {
      await choice
        .first()
        .click({ timeout: 1_000 })
        .catch(() => undefined); // may close meanwhile
      return;
    }
  }
}

/**
 * Plays on until the condition holds: on every page a card from the hand that Forge marks as playable
 * (each card once per turn, some cannot be finished), else answerFirst. play: false = only answer and pass.
 * Not reached in time: an error with what each page shows, and screenshots stuck-1, stuck-2.
 */
export async function playUntil(
  pages: Page[],
  done: () => Promise<boolean>,
  options: { play?: boolean; timeout?: number } = {},
): Promise<void> {
  const end = Date.now() + (options.timeout ?? 45_000);
  const tried = new Set<string>();
  while (!(await done())) {
    if (Date.now() > end) throw new Error(`playUntil: not reached in time\n${await describe(pages)}`);
    for (const [index, page] of pages.entries()) {
      if (options.play === false || !(await playFromHand(page, index, tried))) await answerFirst(page);
    }
    await pages[0]?.waitForTimeout(100);
  }
}

async function playFromHand(page: Page, player: number, tried: Set<string>): Promise<boolean> {
  if ((await page.locator(QUESTION).count()) > 0) return false;
  const now = await turn(page);
  for (const card of await page.locator(".hand .card--mark-actionable[data-card-id]").all()) {
    const id = await card.getAttribute("data-card-id", { timeout: 500 }).catch(() => null);
    const key = `${player}/${now}/${id}`;
    if (id === null || tried.has(key)) continue;
    tried.add(key);
    await card.click({ timeout: 1_000 }).catch(() => undefined);
    return true;
  }
  return false;
}

async function describe(pages: Page[]): Promise<string> {
  const lines: string[] = [];
  for (const [index, page] of pages.entries()) {
    await shot(page, `stuck-${index + 1}`);
    const texts = await page.locator(`.prompt-bar, ${QUESTION}`).allInnerTexts();
    lines.push(`page ${index + 1}, turn ${await turn(page)}: ${texts.join(" | ").replace(/\s+/g, " ")}`);
  }
  return lines.join("\n");
}

/** The number in "Turn N". */
export async function turn(page: Page): Promise<number> {
  const text = await page
    .getByText(/^Turn \d+$/)
    .first()
    .textContent();
  return Number(text?.replace(/\D/g, ""));
}

/** Screenshot <name>.webp in the output directory. */
export async function shot(page: Page, name: string): Promise<void> {
  const webp = await toWebp(page, await page.screenshot(), "image/png");
  writeFileSync(`${process.env.FT_SCENE_OUT}/${name}.webp`, webp);
}

/** Playwright only writes PNG and JPEG, so the browser itself converts, in an empty tab beside the game. */
export async function toWebp(page: Page, image: Buffer, type: string): Promise<Buffer> {
  const tab = await page.context().newPage();
  try {
    const url = await tab.evaluate(
      async (source) => {
        const img = new Image();
        img.src = source;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d")?.drawImage(img, 0, 0);
        return canvas.toDataURL("image/webp", 0.9);
      },
      `data:${type};base64,${image.toString("base64")}`,
    );
    return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  } finally {
    await tab.close();
  }
}
