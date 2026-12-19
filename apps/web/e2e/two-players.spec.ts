import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke test: two friends in two separate browsers. Alex creates a room, Sam joins with the code,
 * both get ready with the prefilled sample deck and answer Forge's opening questions with the first
 * offered answer until both are in the first turn.
 */
test("two players create and join a room and reach the first turn", async ({ browser }) => {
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
  await sam.getByRole("button", { name: "Join", exact: true }).click();

  // The client sends the deck from the start page right after joining.
  for (const page of [alex, sam]) {
    await expect(page.getByText(/Deck accepted \(\d+ cards\)/)).toBeVisible();
  }
  await expect(alex.getByText("Sam", { exact: false }).first()).toBeVisible();

  await alex.getByRole("button", { name: "Ready" }).click();
  await sam.getByRole("button", { name: "Ready" }).click();

  // Both see the game table (turn 0: Forge first asks who goes first and whether to keep the hand).
  for (const page of [alex, sam]) {
    await expect(page.getByText(/^Turn \d+$/)).toBeVisible();
  }
  // Answer whatever Forge asks with the first offered answer until both are in turn 1 or later.
  await expect
    .poll(
      async () => {
        await answerFirst(alex);
        await answerFirst(sam);
        return (await inFirstTurn(alex)) && (await inFirstTurn(sam));
      },
      { timeout: 90_000, intervals: [250] },
    )
    .toBe(true);

  await alexContext.close();
  await samContext.close();
});

async function inFirstTurn(page: Page): Promise<boolean> {
  return (await page.getByText(/^Turn [1-9]\d*$/).count()) > 0;
}

/**
 * Clicks the first enabled button of an open dialog, else Forge's first enabled prompt button. Answer buttons
 * (`.button`) come before cards: at the mulligan the dialog also holds the hand, and a click on a card keeps nothing.
 */
async function answerFirst(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog");
  const answer = dialog.locator("button.button:enabled").first();
  const dialogButton = (await answer.count()) > 0 ? answer : dialog.locator("button:enabled").first();
  if ((await dialogButton.count()) > 0) {
    await dialogButton.click({ timeout: 2_000 }).catch(() => undefined); // dialog may close meanwhile
    return;
  }
  const promptButton = page.locator(".prompt-bar__buttons button:enabled").first();
  if ((await promptButton.count()) > 0) {
    await promptButton.click({ timeout: 2_000 }).catch(() => undefined);
  }
}

async function openStart(page: Page, name: string) {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
  await page.getByLabel("Your name").fill(name);
}
