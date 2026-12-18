import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke test: two friends in two separate browsers. Alex creates a room, Sam joins with the code,
 * both get ready with the prefilled sample deck, and both reach the game table while Forge asks
 * at least one of them the first question of the game (who goes first / keep hand).
 */
test("two players create and join a room and reach the game table", async ({ browser }) => {
  // Separate contexts = separate storage, like two different computers.
  const alexContext = await browser.newContext();
  const samContext = await browser.newContext();
  const alex = await alexContext.newPage();
  const sam = await samContext.newPage();

  await openStart(alex, "Alex");
  await alex.getByRole("button", { name: "Create room" }).click();
  const codeBox = alex.getByLabel("Invite code", { exact: true });
  await expect(codeBox).toHaveText(/^[A-HJ-NP-Z2-9]{6}$/);
  const code = (await codeBox.textContent()) ?? "";

  await openStart(sam, "Sam");
  await sam.getByLabel("Invite code").fill(code.toLowerCase());
  await sam.getByRole("button", { name: "Join" }).click();

  // The client sends the deck from the start page right after joining.
  for (const page of [alex, sam]) {
    await expect(page.getByText(/Deck accepted \(\d+ cards\)/)).toBeVisible();
  }
  await expect(alex.getByText("Sam", { exact: false }).first()).toBeVisible();

  await alex.getByRole("button", { name: "Ready" }).click();
  await sam.getByRole("button", { name: "Ready" }).click();

  // Both see the game table. It still shows turn 0: before the first turn Forge asks a player
  // (who goes first, keep or mulligan) and nobody answers in this test.
  for (const page of [alex, sam]) {
    await expect(page.getByText(/^Turn \d+$/)).toBeVisible();
  }
  // That question must have reached a browser: someone has enabled Forge buttons or a dialog.
  await expect
    .poll(async () => (await promptButtons(alex)) + (await promptButtons(sam)), { timeout: 60_000 })
    .toBeGreaterThan(0);

  await alexContext.close();
  await samContext.close();
});

async function openStart(page: Page, name: string) {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
  await page.getByLabel("Your name").fill(name);
}

/** Enabled Forge buttons (OK/Cancel with Forge's labels) in the prompt bar, or buttons of an open dialog. */
async function promptButtons(page: Page): Promise<number> {
  const inBar = page.locator(".prompt-bar__buttons button:enabled");
  const inDialog = page.getByRole("dialog").getByRole("button");
  return (await inBar.count()) + (await inDialog.count());
}
