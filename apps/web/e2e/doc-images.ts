import { mkdirSync, rmdirSync, writeFileSync } from "node:fs";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { answerFirst, deck, openStart, QUESTION, shot, toWebp } from "./table";

/**
 * The scenes of the screenshots in docs/images, one test per picture (named like the file). Not part of the
 * smoke test: .claude/skills/browser-check/doc-images.sh runs them with card images. Each game starts from a
 * fixed board (Forge's puzzle format); "human" is Alex, who creates the room, "ai" is Sam. The draft scene
 * needs no board: Alex drafts against seven AI players.
 */

const STATE = process.env.FT_START_STATE ?? "";
const OUT = process.env.FT_SCENE_OUT ?? "";
test.describe.configure({ mode: "parallel" });
// All games read the same state file, so only one scene at a time may write it and start its game.
const LOCK = STATE + ".lock";
test.setTimeout(60_000);
test.use({ viewport: { width: 1440, height: 900 } });

const many = (n: number, ...cards: string[]) => Array.from({ length: n }, (_, i) => cards[i % cards.length]).join(";");
/** Writes the board of the next game and takes the lock, which duel() releases once the game has started. */
async function state(lines: Record<string, string | number>) {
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
type Settings = Record<string, string>;
async function newPage(browser: Browser, settings: Settings, scale = 1): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: scale,
    locale: "en-US",
  });
  await context.addInitScript((s) => {
    for (const [k, v] of Object.entries(s))
      if (localStorage.getItem(`forge-table.${k}`) === null) localStorage.setItem(`forge-table.${k}`, v);
  }, settings);
  return context.newPage();
}
/** Alex and Sam start a game in their own room, with the board from state(). */
async function duel(browser: Browser, alexDeck: string, samDeck: string, settings: Settings = {}, scale = 1) {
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
const side = (p: Page, s: "you" | "opponent") => p.locator(`.player-area--${s}`);
const card = (root: Locator | Page, name: string) => root.locator(`[data-card-id][aria-label*="${name}"]`).first();
const prompt = async (p: Page) => (await p.locator(".prompt-bar").innerText()).replace(/\s+/g, " ");
const ok = (p: Page) =>
  p.locator(".prompt-bar__buttons button.button--primary:enabled").first().click({ timeout: 700 });
async function until(p: Page, text: RegExp, step?: () => Promise<unknown>) {
  for (let i = 0; i < 25; i++) {
    if (text.test(await prompt(p))) return;
    await step?.();
    await p.waitForTimeout(400);
  }
  await shot(p, "stuck");
  throw new Error(`no ${text}: ${await prompt(p)}`);
}
/** Sam attacks with the named creatures; afterwards Alex is asked for blockers. */
async function attack(alex: Page, sam: Page, names: string[]) {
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
async function block(alex: Page, pairs: [string, string][]) {
  for (const [attacker, blocker] of pairs) {
    await card(side(alex, "opponent"), attacker).click();
    await alex.waitForTimeout(300);
    await card(side(alex, "you"), blocker).click();
    await alex.waitForTimeout(400);
  }
}
async function photo(p: Page, name: string) {
  await p.mouse.move(720, 440);
  await p.waitForTimeout(2500); // images, life changes and arrows settle
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => undefined))));
  await shot(p, name);
}

/** Forge's view shows the turn number of the state file only after a turn change: pass the turn once. */
async function nextTurn(from: Page, to: Page, n: number) {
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
/** Items on the stack; a stack of only your own spells starts collapsed (phase 047): the pictures show it open. */
async function stackItems(p: Page): Promise<number> {
  const open = p.locator(".stack__open");
  if (await open.count()) await open.click({ timeout: 1000 }).catch(() => undefined);
  return p.locator(".stack__item").count();
}
/** Casts a hand card at a target; stops with the spell on the stack. */
async function cast(p: Page, name: string, target?: Locator) {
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

test("start", async ({ browser }) => {
  const p = await newPage(browser, {});
  await openStart(p, "Alex");
  await p.getByRole("combobox", { name: "Saved or sample deck" }).first().click();
  await p.getByRole("option", { name: "Boros Flyers" }).click();
  await p.waitForTimeout(3000); // card images
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await p.mouse.move(2, 890);
  await p.waitForTimeout(500);
  await shot(p, "start");
});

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
  const { alex, sam } = await duel(browser, deck("selesnya-counters"), deck("rakdos-lizards"));
  await nextTurn(alex, sam, 12);
  await attack(alex, sam, ["Fireglass Mentor", "Gastal Thrillseeker", "Flamecache Gecko"]);
  await block(alex, [
    ["Gastal Thrillseeker", "Bejeweled Warg"],
    ["Fireglass Mentor", "Surrak"],
  ]);
  await photo(alex, "combat");
});

test("colours", async ({ browser }) => {
  await state({
    activeplayer: "human",
    activephase: "MAIN2",
    turn: 9,
    humanlife: 18,
    ailife: 15,
    humanhand: "Snakeskin Veil;Negate;Ouroboroid;Island",
    humanbattlefield:
      "Forest;Forest;Island;Thornwood Falls;Reliquary Tower;Llanowar Elves;Frog Butler;Warden of the Grove",
    humangraveyard: "Bite Down",
    humanlibrary: many(45, "Forest", "Island"),
    aihand: "Burst Lightning",
    aibattlefield:
      "Sunbillow Verge;Sunbillow Verge;Mountain;Plains;Inspiring Vantage;Starfield Shepherd;Cosmogrand Zenith;Sage of the Skies",
    aigraveyard: "Get Lost",
    ailibrary: many(44, "Plains", "Mountain"),
  });
  const { alex, sam } = await duel(browser, deck("simic-counters"), deck("boros-flyers"), { backgrounds: "papercut" });
  await nextTurn(alex, sam, 10);
  await attack(alex, sam, ["Cosmogrand Zenith", "Sage of the Skies"]);
  await block(alex, [["Cosmogrand Zenith", "Warden of the Grove"]]);
  await ok(alex);
  await until(sam, /priority/i);
  await cast(sam, "Burst Lightning", card(side(sam, "opponent"), "Warden of the Grove"));
  await ok(sam);
  await until(alex, /priority/i);
  await photo(alex, "colours");
});

test("text-cards", async ({ browser }) => {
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
  const { alex, sam } = await duel(browser, deck("dimir-graveyard-midrange"), deck("gruul-stompy"), {
    backgrounds: "stars",
    cardImages: "off",
    gameLog: "on",
  });
  await nextTurn(sam, alex, 9);
  await card(alex.locator(".hand").last(), "Swamp").click();
  await expect(card(alex.locator(".hand").last(), "Swamp")).toHaveCount(0);
  await cast(alex, "Bitter Triumph", card(side(alex, "opponent"), "Spinner of Souls"));
  await photo(alex, "text-cards");
});

test("commander", async ({ browser }) => {
  await state({
    activeplayer: "ai",
    activephase: "MAIN2",
    turn: 14,
    humanlife: 34,
    ailife: 27,
    humancommand: "Eshki, Temur's Roar|Set:TDC|IsCommander",
    humanhand: "Glorybringer|Set:TDC;Kodama's Reach|Set:TDC;Chaos Warp|Set:TDC",
    humanbattlefield:
      "Forest;Forest;Mountain;Island;Cinder Glade|Set:TDC;Hinterland Harbor|Set:TDC;Command Tower|Set:TDC;Sol Ring|Set:TDC;Dragon Tempest|Set:TDC;Thunderbreak Regent|Set:TDC;Keiga, the Tide Star|Set:TDC;Dragonlord's Servant|Set:TDC",
    humangraveyard: "Farseek|Set:TDC",
    humanlibrary: many(82, "Sulfur Falls|Set:TDC"),
    aibattlefield:
      "Swamp;Swamp;Plains;Mountain;Nomad Outpost|Set:C17;Reliquary Tower;Rakdos Signet|Set:C17;Blood Artist|Set:C17;Vampire Nighthawk|Set:C17;Captivating Vampire|Set:C17;Edgar Markov|Set:C17|IsCommander",
    aihand: "Swamp;Plains;Mountain;Damnable Pact",
    aigraveyard: "Syphon Mind|Set:C17",
    ailibrary: many(80, "Swamp", "Plains", "Mountain"),
  });
  // A Constructed room: the lists only give the decks' colours, the board comes from the state.
  const colours = (...lands: string[]) => {
    const spell: Record<string, string> = {
      Plains: "Savannah Lions",
      Island: "Opt",
      Swamp: "Duress",
      Mountain: "Shock",
      Forest: "Llanowar Elves",
    };
    return lands.map((land) => `4 ${spell[land] ?? ""}\n16 ${land}`).join("\n");
  };
  const { alex, sam } = await duel(
    browser,
    colours("Island", "Mountain", "Forest"),
    colours("Mountain", "Swamp", "Plains"),
    { backgrounds: "glass" },
  );
  await nextTurn(sam, alex, 15);
  await photo(alex, "commander");
});

test("table-overview and stops", async ({ browser }) => {
  await state({
    activeplayer: "ai",
    activephase: "MAIN2",
    turn: 8,
    humanlife: 18,
    ailife: 15,
    humanhand: "Get Lost;No More Lies;Serra Angel",
    humanbattlefield:
      "Island;Island;Plains;Plains;Floodfarm Verge;Deserted Beach;Serra Angel;Warden of Evos Isle;Arcane Encyclopedia",
    humangraveyard: "Opt",
    humanlibrary: many(46, "Plains", "Island"),
    aihand: "Duress;Swamp;Forest;Swamp",
    aigraveyard: "Bitter Triumph;Duress",
    ailibrary: many(45, "Swamp", "Forest"),
    aibattlefield:
      "Swamp;Swamp;Forest;Wastewood Verge;Reliquary Tower;Llanowar Elves;Salt Vampire;Sanctum Lurker;Ghoulcaller's Bell",
  });
  const { alex, sam } = await duel(
    browser,
    deck("azorius-control"),
    deck("golgari-demon-midrange"),
    {
      phaseStops: JSON.stringify({
        ownTurn: ["MAIN1", "MAIN2"],
        opponentTurn: ["COMBAT_DECLARE_ATTACKERS", "END_OF_TURN"],
      }),
    },
    2,
  );
  await nextTurn(sam, alex, 9);
  await cast(alex, "Get Lost", card(side(alex, "opponent"), "Salt Vampire"));
  await alex.mouse.move(720, 440);
  await alex.waitForTimeout(2500);
  const box = await alex.locator(".phase-bar__rows").boundingBox();
  if (!box) throw new Error("no phase strip");
  const clip = { x: 440, y: box.y - 2, width: 1000, height: box.height + 4 };
  writeFileSync(OUT + "/stops.webp", await toWebp(alex, await alex.screenshot({ clip }), "image/png"));
  // Numbered frames around the areas; the numbers are explained in docs/playing.md.
  await alex.evaluate(() => {
    type R = { l: number; t: number; r: number; b: number };
    const rect = (els: Iterable<Element>, pad = 4): R | null => {
      const rs = [...els].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      if (!rs.length) return null;
      return {
        l: Math.max(3, Math.min(...rs.map((r) => r.left)) - pad),
        t: Math.max(3, Math.min(...rs.map((r) => r.top)) - pad),
        r: Math.min(innerWidth - 3, Math.max(...rs.map((r) => r.right)) + pad),
        b: Math.min(innerHeight - 3, Math.max(...rs.map((r) => r.bottom)) + pad),
      };
    };
    const clipTop = (r: R | null) => r && { ...r, t: Math.max(38, r.t) };
    const q = (s: string) => [...document.querySelectorAll(s)];
    const named = (s: string, names: string[]) =>
      q(s + " [data-card-id]").filter((e) => names.includes(e.getAttribute("aria-label") ?? ""));
    const you = ".player-area--you",
      opp = ".player-area--opponent";
    const areas: [R | null, "in" | "left" | "right" | "below"][] = [
      [rect(q("header > *:not(h1)"), 3), "below"],
      [rect(q(opp + " .avatar, " + opp + " .player-area__stats > *")), "right"],
      [clipTop(rect(q(".hand--others .card"))), "right"],
      [rect(q(opp + " .zones")), "left"],
      [rect(q(".phase-bar__rows"), 18), "left"],
      [
        rect(named(you, ["Island", "Plains", "Floodfarm Verge", "Deserted Beach"]).filter((e) => !e.closest(".hand"))),
        "left",
      ],
      [rect(named(you, ["Serra Angel", "Warden of Evos Isle"]).filter((e) => !e.closest(".hand"))), "left"],
      [rect(named(you, ["Arcane Encyclopedia"])), "left"],
      [rect(q(".stack")), "right"],
      [rect(q(you + " .avatar")), "right"],
      [rect(q(you + " .zones")), "right"],
      [rect(q(".hand:not(.hand--others) .card")), "left"],
      [rect(q(".prompt-bar")), "left"],
    ];
    const place = (e: HTMLElement, left: number, top: number, width: number, height: number) => {
      for (const [k, v] of Object.entries({ left, top, width, height })) e.style.setProperty(k, `${String(v)}px`);
    };
    const layer = document.createElement("div");
    layer.style.cssText = "position:fixed;inset:0;z-index:99999;pointer-events:none;font:700 19px system-ui";
    areas.forEach(([r, at], i) => {
      if (!r) {
        throw new Error(`no area ${String(i + 1)}`);
      }
      const frame = document.createElement("div");
      frame.style.cssText =
        "position:absolute;box-sizing:border-box;border:2px dashed #fff;border-radius:10px;box-shadow:0 0 0 1px #000a";
      place(frame, r.l, r.t, r.r - r.l, r.b - r.t);
      const dot = document.createElement("div");
      const x =
        at === "right" ? Math.min(innerWidth - 34, r.r - 16) : at === "left" ? Math.max(3, r.l - 16) : r.l + 380;
      const y = at === "below" ? r.b - 8 : Math.max(2, Math.min(innerHeight - 36, (r.t + r.b) / 2 - 16));
      dot.style.cssText =
        "position:absolute;border-radius:50%;display:grid;place-items:center;background:#fff;color:#111;border:2px solid #111;box-sizing:border-box";
      place(dot, x, y, 32, 32);
      dot.textContent = String(i + 1);
      layer.append(frame, dot);
    });
    document.body.append(layer);
  });
  writeFileSync(OUT + "/table-overview.webp", await toWebp(alex, await alex.screenshot({ scale: "css" }), "image/png"));
});

test("backgrounds", async ({ browser }) => {
  await state({
    activeplayer: "ai",
    activephase: "MAIN2",
    turn: 4,
    humanlife: 20,
    ailife: 19,
    humanhand: "Opt;Shock;Island",
    humanbattlefield: "Island;Mountain;Mountain;Goblin Electromancer",
    humanlibrary: many(50, "Island", "Mountain"),
    aihand: "Duress;Swamp;Forest",
    aibattlefield: "Plains;Forest;Reliquary Tower;Llanowar Elves;Serra Angel",
    ailibrary: many(50, "Plains", "Forest"),
  });
  const { alex, sam } = await duel(browser, deck("izzet-spells-control"), deck("selesnya-counters"));
  await nextTurn(sam, alex, 5);
  const shots: string[] = [];
  for (const [style, motif] of [
    ["pixels", "landscape"],
    ["map", "landscape"],
    ["manuscript", "landscape"],
    ["plain", "pattern"],
  ] as const) {
    // Each half shows its own player's choice (phase 047): both choose the same, so the whole table shows it.
    for (const p of [sam, alex]) {
      await p.evaluate(
        ([s, m]) => {
          localStorage.setItem("forge-table.backgrounds", s);
          localStorage.setItem("forge-table.backgroundMotif", m);
        },
        [style, motif] as const,
      );
      await p.reload();
      await expect(p.getByText(/^Turn \d+$/)).toBeVisible();
    }
    await expect(alex.locator(".turn-notice")).toHaveCount(0, { timeout: 8000 }); // "Your turn" after the reload
    await alex.mouse.move(720, 440);
    await alex.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await alex.waitForTimeout(1800);
    shots.push((await alex.screenshot()).toString("base64"));
  }
  const tab = await alex.context().newPage();
  const url = await tab.evaluate(async (list) => {
    const c = document.createElement("canvas");
    c.width = 1440;
    c.height = 900;
    const g = c.getContext("2d");
    if (!g) throw new Error("no canvas");
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 1440, 900);
    for (const [i, b] of list.entries()) {
      const img = new Image();
      img.src = "data:image/png;base64," + b;
      await img.decode();
      g.drawImage(img, (i % 2) * 723, Math.floor(i / 2) * 453, 717, 448);
    }
    return c.toDataURL("image/webp", 0.9);
  }, shots);
  writeFileSync(OUT + "/backgrounds.webp", Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
});

test("stack-and-preview", async ({ browser }) => {
  await state({
    activeplayer: "human",
    activephase: "MAIN2",
    turn: 7,
    humanlife: 14,
    ailife: 18,
    humanhand: "Opt;Burst Lightning;Goblin Electromancer",
    humanbattlefield:
      "Island;Island;Mountain;Reliquary Tower;Mountain|Tapped;Goblin Electromancer;Guttersnipe;Arcane Encyclopedia",
    humangraveyard: "Opt;Shock",
    humanlibrary: many(48, "Island", "Mountain"),
    aihand: "Serra Angel;Vampire Nighthawk;Duress",
    aigraveyard: "Duress;Get Lost",
    ailibrary: many(47, "Plains", "Swamp"),
    aibattlefield:
      "Plains;Plains;Plains;Plains;Plains;Hinterland Sanctifier;Hinterland Sanctifier;Ajani's Pridemate;Authority of the Consuls;Arcane Encyclopedia",
  });
  const { alex, sam } = await duel(browser, deck("izzet-spells-control"), deck("orzhov-lifegain"), {
    backgrounds: "woodblock",
  });
  await nextTurn(alex, sam, 8);
  await card(sam.locator(".hand").last(), "Serra Angel").click();
  for (let i = 0; i < 25 && (await stackItems(alex)) < 2; i++) {
    await sam.waitForTimeout(350);
    if (!/priority|waiting/i.test(await prompt(sam))) await answerFirst(sam);
    else if (/priority/i.test(await prompt(sam)) && (await stackItems(sam))) await ok(sam).catch(() => undefined);
    if (/priority/i.test(await prompt(alex)) && (await stackItems(alex)) === 1) await ok(alex).catch(() => undefined);
  }
  await until(alex, /priority/i, () => ok(sam).catch(() => undefined));
  await alex.waitForTimeout(1500);
  await side(alex, "opponent")
    .locator('[data-card-id][aria-label="Hinterland Sanctifier"]')
    .last()
    .hover({ timeout: 3000 });
  await alex.waitForTimeout(1500);
  await expect(alex.locator(".stack__item")).toHaveCount(2);
  await shot(alex, "stack-and-preview");
});

/** Mouse into a corner, so that no card shows its large preview in the picture. */
async function still(p: Page) {
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await p.mouse.move(2, 890);
  await p.waitForTimeout(500);
}

test("draft and deck-builder", async ({ browser }) => {
  test.setTimeout(240_000);
  // Forge's pick scores and pick tips are off by default; the pictures show them.
  const p = await newPage(browser, { showRatings: "on" });
  await openStart(p, "Alex");
  await p.getByRole("button", { name: "Open a draft" }).click();
  await expect(p.getByRole("heading", { name: "Draft lobby" })).toBeVisible();
  await p.getByRole("combobox", { name: "Set", exact: true }).selectOption({ label: "Foundations (FDN)" });
  await p.getByRole("textbox", { name: "Seed" }).fill("C06135565C9BA72B");
  await p.getByRole("combobox", { name: "Seats", exact: true }).selectOption("8");
  await p.getByRole("button", { name: "Apply settings" }).click();
  await p.waitForTimeout(1000);
  await p.getByRole("button", { name: "Start draft" }).click();

  const heading = p.getByText(/^Pack \d of \d · pick \d+$/);
  await expect(heading).toHaveText("Pack 1 of 3 · pick 1", { timeout: 30_000 });
  await p.waitForTimeout(4000); // card images
  await still(p);
  await shot(p, "draft");

  // Take the first card of every pack until the deck builder opens.
  const build = p.getByRole("heading", { name: "Build your deck" });
  while (!(await build.isVisible())) {
    const card = p.locator(".draft__cards .draft__card").first();
    if (!(await card.isVisible())) {
      await p.waitForTimeout(200);
      continue;
    }
    const before = await heading.textContent().catch(() => "");
    await card.click({ position: { x: 40, y: 60 } });
    await expect
      .poll(async () => (await build.isVisible()) || (await heading.textContent().catch(() => "")) !== before, {
        timeout: 30_000,
      })
      .toBe(true);
  }
  await p.getByRole("button", { name: "Suggest deck" }).click();
  await expect(p.getByText(/^Deck \(40 cards\)$/)).toBeVisible();
  await p.waitForTimeout(4000); // card images
  await still(p);
  await shot(p, "deck-builder");
});
