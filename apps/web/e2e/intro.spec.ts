import { expect, test, type Page } from "@playwright/test";

/**
 * The intro of Soft Cap Games (public/softcap-splash.js) in front of the start page. It stays away from controlled
 * browsers, so the other tests never see it; here the browser denies being controlled.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
  });
});

/** The intro ignores input in its first 300 ms, so that the click that opened the page does not skip it. */
const LOCKED_MS = 400;
/** It ends by itself after 3.1 s plus 0.35 s to fade; a skipped one has to be gone well before that. */
const SKIPPED_WITHIN_MS = 1_500;

const intro = (page: Page) => page.locator("#softcap-splash");
const settingsButton = (page: Page) => page.getByRole("button", { name: "Settings", exact: true });
const settingsDialog = (page: Page) => page.getByRole("dialog", { name: "Settings", exact: true });

test("the intro lies on top, ends by itself and does not come back after a reload", async ({ page }) => {
  await page.goto("/");
  await expect(intro(page)).toBeVisible();
  await expect(settingsButton(page)).toBeAttached(); // the start page loads behind it
  const onTop = () => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.id;
  expect(await page.evaluate(onTop)).toBe("softcap-splash");
  await expect(intro(page)).toHaveCount(0, { timeout: 10_000 });

  await page.reload();
  await expect(settingsButton(page)).toBeVisible();
  expect(await page.evaluate(() => window.softCapSplash?.active)).toBe(false);
  await expect(intro(page)).toHaveCount(0);

  // the same logo stays at the end of the start page
  const logo = page.getByRole("img", { name: "Soft Cap Games" });
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("a key that skips the intro does not reach the game", async ({ page }) => {
  await page.goto("/");
  await expect(intro(page)).toBeVisible();
  await settingsButton(page).focus();
  await page.waitForTimeout(LOCKED_MS);
  await page.keyboard.press("Enter");
  await expect(intro(page)).toHaveCount(0, { timeout: SKIPPED_WITHIN_MS });
  await expect(settingsDialog(page)).toHaveCount(0);

  await page.keyboard.press("Enter"); // the same key without the intro
  await expect(settingsDialog(page)).toBeVisible();
});

test("a click that skips the intro does not reach the game", async ({ page }) => {
  await page.goto("/");
  await expect(intro(page)).toBeVisible();
  const box = await settingsButton(page).boundingBox();
  if (!box) throw new Error("the settings button has no place on the page");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.waitForTimeout(LOCKED_MS);
  await page.mouse.click(x, y);
  await expect(intro(page)).toHaveCount(0, { timeout: SKIPPED_WITHIN_MS });
  await expect(settingsDialog(page)).toHaveCount(0);

  await page.mouse.click(x, y); // the same click without the intro
  await expect(settingsDialog(page)).toBeVisible();
});
