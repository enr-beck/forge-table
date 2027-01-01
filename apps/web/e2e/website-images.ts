import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { attack, block, card, cast, duel, many, newPage, nextTurn, photo, side, state, still } from "./duel";
import { deck, openStart, shot, toWebp } from "./table";

/**
 * The pictures for the page on softcapgames.com (docs/images/website), taken with
 * .claude/skills/browser-check/doc-images.sh --website. Screenshots exist in German and English (-de, -en). Card images
 * only show in the draft and the combat; "stack" shows text cards.
 */

const OUT = process.env.FT_SCENE_OUT ?? "";
test.describe.configure({ mode: "parallel" });
test.setTimeout(90_000);
test.use({ viewport: { width: 1440, height: 900 } });

/** Takes the picture in both languages. The helpers look for English texts, so this comes last in a scene. */
async function inBoth(p: Page, name: string, take: (p: Page, name: string) => Promise<void>) {
  for (const language of ["de", "en"]) {
    await p.evaluate((l) => localStorage.setItem("forge-table.locale", l), language);
    await p.reload();
    await p.waitForTimeout(5000); // "Your turn" and the other notices go away, card images load
    await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await take(p, `${name}-${language}`);
  }
}

test("combat", async ({ browser }) => {
  await state({
    activeplayer: "human",
    activephase: "MAIN2",
    turn: 11,
    humanlife: 16,
    ailife: 13,
    humanhand: "Practiced Offense;Pawpatch Recruit;Temple Garden;Seam Rip",
    humanbattlefield:
      "Forest|Tapped;Forest|Tapped;Forest;Hushwood Verge;Reliquary Tower;Plains;Llanowar Elves|Tapped;Surrak, Elusive Hunter;Bejeweled Warg|Counters:P1P1=2;Brightglass Gearhulk;Pawpatch Recruit",
    humangraveyard: "Practiced Offense;Llanowar Elves",
    humanlibrary: many(44, "Forest", "Plains"),
    aihand: "Burst Lightning;Swamp",
    aibattlefield:
      "Blazemire Verge;Blazemire Verge;Swamp;Swamp;Mountain;Mountain;Fireglass Mentor;Gastal Thrillseeker|Counters:P1P1=2;Flamecache Gecko;Gev, Scaled Scorch",
    aigraveyard: "Burst Lightning;Stingerquill Charm;Hired Claw",
    ailibrary: many(43, "Swamp", "Mountain"),
  });
  const { alex, sam } = await duel(browser, deck("selesnya-gearhulk-counters"), deck("rakdos-gev-lizards"), {}, 2);
  await nextTurn(alex, sam, 12);
  await attack(alex, sam, ["Fireglass Mentor", "Gastal Thrillseeker", "Flamecache Gecko"]);
  await block(alex, [
    ["Gastal Thrillseeker", "Bejeweled Warg"],
    ["Fireglass Mentor", "Surrak"],
  ]);
  await inBoth(alex, "combat", photo);
});

test("stack", async ({ browser }) => {
  await state({
    activeplayer: "ai",
    activephase: "MAIN2",
    turn: 8,
    humanlife: 17,
    ailife: 14,
    humanhand: "Theorix Charm;Bitter Triumph;Overlord of the Balemurk;Winternight Stories",
    humanbattlefield: "Gloomlake Verge;Gloomlake Verge;Swamp;Shipwreck Marsh;Swamp;Island;Seasoned Cryomancer;Deceit",
    humangraveyard: "Winternight Stories;Duress",
    humanlibrary: many(43, "Swamp", "Island"),
    aihand: "Defend the Rider;Forest;Ouroboroid",
    aibattlefield:
      "Mountain;Mountain;Forest;Forest;Rockfall Vale;Reliquary Tower;Training Compound;Intrepid Paleontologist;Llanowar Elves;Spinner of Souls;Wildgrowth Archaic|Counters:P1P1=2;Halana and Alena, Partners;Ambitious Augmenter",
    aigraveyard: "Samut, Hazoret's Champion",
    ailibrary: many(43, "Forest", "Mountain"),
  });
  const { alex, sam } = await duel(
    browser,
    deck("dimir-uldaros-graveyard"),
    deck("gruul-ouroboroid-stompy"),
    {
      backgrounds: "stars",
      cardImages: "off",
      gameLog: "on",
    },
    2,
  );
  await nextTurn(sam, alex, 9);
  await card(alex.locator(".hand").last(), "Swamp").click();
  await expect(card(alex.locator(".hand").last(), "Swamp")).toHaveCount(0);
  await cast(alex, "Bitter Triumph", card(side(alex, "opponent"), "Spinner of Souls"));
  await inBoth(alex, "stack", photo);
});

test("draft", async ({ browser }) => {
  const p = await newPage(browser, { showRatings: "on" }, 2);
  await openStart(p, "Alex");
  await p.getByRole("button", { name: "Open a draft" }).click();
  await p.getByRole("combobox", { name: "Set", exact: true }).selectOption({ label: "Foundations (FDN)" });
  await p.getByRole("textbox", { name: "Seed" }).fill("C06135565C9BA72B");
  await p.getByRole("combobox", { name: "Seats", exact: true }).selectOption("8");
  await p.getByRole("button", { name: "Apply settings" }).click();
  await p.waitForTimeout(1000);
  await p.getByRole("button", { name: "Start draft" }).click();
  await expect(p.getByText("Pack 1 of 3 · pick 1", { exact: true })).toBeVisible({ timeout: 30_000 });
  await inBoth(p, "draft", async (page, name) => {
    await still(page);
    await shot(page, name);
  });
});

/** Only the background of the own half, without the table in front of it. */
test("looks", async ({ browser }) => {
  await state({ activeplayer: "human", activephase: "MAIN1", turn: 1, humanlife: 20, ailife: 20 });
  const { alex } = await duel(browser, deck("izzet-ral-spells"), deck("selesnya-gearhulk-counters"));
  // Name of the picture, style, colours, size. The grounds are behind the page itself: softcapgames-website has copies.
  const looks = [
    ["look-plain", "plain", "ur", 1200, 600],
    ["look-woodblock", "woodblock", "u", 1200, 600],
    ["look-pixels", "pixels", "r", 1200, 600],
    ["look-map", "map", "ug", 1200, 600],
    ["look-glass", "glass", "rg", 1200, 600],
    ["look-stars", "stars", "ub", 1200, 600],
    ["look-papercut", "papercut", "g", 1200, 600],
    ["look-manuscript", "manuscript", "wr", 1440, 436], // its frame needs the shape of a real half
    ["look-nouveau", "nouveau", "wg", 1200, 600],
    ["look-watercolor", "watercolor", "ug", 1200, 600],
    ["look-blueprint", "blueprint", "u", 1200, 600],
    ["ground-volcano", "plain", "r", 1920, 1100],
    ["ground-stars", "stars", "ub", 1920, 1100],
    ["ground-forest", "plain", "g", 1920, 1100],
  ] as const;
  for (const [name, style, colors, width, height] of looks) {
    await alex.setViewportSize({ width, height });
    await alex.evaluate(
      ([s, c]) => {
        localStorage.setItem("forge-table.backgrounds", s);
        localStorage.setItem("forge-table.backgroundColors", c);
        localStorage.setItem("forge-table.backgroundBrightness", "80");
      },
      [style, colors] as const,
    );
    await alex.reload();
    await expect(alex.locator(".phase-bar")).toBeVisible();
    await alex.addStyleTag({
      content: `* { visibility: hidden !important; }
        :has(.table-bg--you) { transform: none !important; contain: none !important; }
        .table-bg--you { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; }
        .table-bg--you, .table-bg--you * { visibility: visible !important; }`,
    });
    await alex.waitForTimeout(1200); // fades in
    writeFileSync(`${OUT}/${name}.webp`, await toWebp(alex, await alex.screenshot(), "image/png"));
  }
});
