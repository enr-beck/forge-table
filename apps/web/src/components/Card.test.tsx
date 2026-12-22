import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CardState } from "@forge-table/protocol";
import { Card } from "./Card.tsx";
import { CardImagesProvider, PREVIEW_MOVE_PX } from "./CardImages.tsx";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { fixtureState } from "../test/fixtures.ts";
import { App } from "../App.tsx";
import {
  CARD_IMAGES_KEY,
  STANDARD_ART_KEY,
  cardImageUrl,
  imageBaseUrl,
  loadCardImagesSetting,
  loadCardImageStyle,
  loadStandardArtSetting,
} from "../game/cardImages.ts";
import { PREVIEW_DELAY_MS } from "../game/timings.ts";
import type { SocketFactory } from "../net/useGateway.ts";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

const [you, opponent] = fixtureState.players;
const bolt = you!.hand[0]!; // has an imageKey in the fixtures
const hidden = opponent!.hand[0]!;
const bears = opponent!.battlefield[0]!;

function renderCard(card: CardState, enabled = true) {
  return renderIn(
    <CardImagesProvider enabled={enabled}>
      <Card card={card} />
    </CardImagesProvider>,
  );
}

describe("card image URL", () => {
  it("comes from the gateway's imageKey only, never for hidden or face-down cards", () => {
    expect(cardImageUrl(bolt)).toMatch(new RegExp(`/img/${bolt.imageKey}$`));
    expect(cardImageUrl(hidden)).toBeNull();
    expect(cardImageUrl({ ...bolt, faceDown: true })).toBeNull();
    expect(cardImageUrl({ ...bolt, imageKey: null })).toBeNull();
  });

  it("asks the gateway for a regular printing with the standard art setting", () => {
    expect(cardImageUrl(bolt, true)).toBe(`${cardImageUrl(bolt) ?? ""}?art=standard&rev=2`);
    expect(cardImageUrl(hidden, true)).toBeNull();
  });

  it("is served by the gateway's own origin", () => {
    expect(imageBaseUrl("ws://localhost:5173/ws")).toBe("http://localhost:5173");
    expect(imageBaseUrl("wss://abc.trycloudflare.com/ws")).toBe("https://abc.trycloudflare.com");
  });
});

describe("halves and symbols on the text face", () => {
  const half = (name: string, manaCost: string, text: string, frameColors: string, typeLine = "Instant") => ({
    name,
    manaCost,
    typeLine,
    text,
    power: null,
    toughness: null,
    loyalty: null,
    imageKey: null,
    keywords: [],
    frameColors,
  });
  const face = (card: CardState) => renderCard(card, false).container;

  it("draws {T}, coloured, generic and hybrid symbols in the rules text", () => {
    const text = face({ ...bolt, text: "{T}: Add {R}. {2}{R/W}, {Q}: Draw." }).querySelector(".card__text")!;
    const classes = [...text.querySelectorAll(".mana-symbol")].map((s) => s.className.replace("mana-symbol ", ""));
    expect(classes).toEqual([
      "mana-symbol--tap",
      "mana-symbol--r",
      "mana-symbol--generic",
      "mana-symbol--hybrid",
      "mana-symbol--tap mana-symbol--untap",
    ]);
    expect(text.querySelector(".mana-symbol--tap")?.getAttribute("aria-label")).toBe("{T}");
    expect(text.textContent).toContain(": Add ");
  });

  it("shows a split card's halves with their own costs instead of the sum", () => {
    const fireIce: CardState = {
      ...bolt,
      name: "Fire // Ice",
      manaCost: "{2}{R}{U}",
      layout: "split",
      parts: [half("Fire", "{1}{R}", "Fire deals 2 damage.", "R"), half("Ice", "{1}{U}", "Tap target permanent.", "U")],
    };
    const container = face(fireIce);
    expect(container.querySelector(".card__title .mana-cost")).toBeNull();
    const halves = [...container.querySelectorAll(".card__half")];
    expect(halves.map((h) => h.querySelector(".card__half-name")?.textContent)).toEqual(["Fire", "Ice"]);
    expect(halves.map((h) => h.querySelector(".mana-cost")?.getAttribute("aria-label"))).toEqual(["{1}{R}", "{1}{U}"]);
  });

  it("shows an adventure on the left and the card's own text on the right", () => {
    const borrower: CardState = {
      ...bolt,
      name: "Brazen Borrower",
      manaCost: "{1}{U}{U}",
      layout: "adventure",
      parts: [
        half("Brazen Borrower", "{1}{U}{U}", "Flash", "U", "Creature - Faerie Rogue"),
        half("Petty Theft", "{1}{U}", "Return target nonland permanent.", "U", "Instant - Adventure"),
      ],
    };
    const halves = face(borrower).querySelector(".card__halves--adventure")!;
    expect(halves.querySelector(".card__half-name")?.textContent).toBe("Petty Theft");
    expect(halves.querySelector(".card__half-type")?.textContent).toBe("Instant - Adventure");
    expect(halves.lastElementChild?.textContent).toBe("Flash");
  });
});

describe("Card faces", () => {
  it("shows the text face while the image loads, then the image", () => {
    const view = renderCard(bolt);
    const img = view.container.querySelector("img.card__image");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(view.container.querySelector(".card__name")?.textContent).toBe("Lightning Bolt");

    fireEvent.load(img!);
    const card = view.container.querySelector('[data-card-id="101"]');
    expect(card?.classList.contains("card--image")).toBe(true);
    expect(view.container.querySelector(".card__name")).toBeNull();
    expect(card?.getAttribute("aria-label")).toBe("Lightning Bolt");
  });

  it("falls back to text when the image fails", () => {
    const view = renderCard(bolt);
    fireEvent.error(view.container.querySelector("img.card__image")!);
    expect(view.container.querySelector("img.card__image")).toBeNull();
    expect(view.container.querySelector(".card__name")?.textContent).toBe("Lightning Bolt");
  });

  it("shows text only when images are switched off or no image is known", () => {
    expect(renderCard(bolt, false).container.querySelector("img")).toBeNull();
    cleanup();
    const view = renderCard({ ...bolt, imageKey: null });
    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.querySelector(".card__name")?.textContent).toBe("Lightning Bolt");
  });

  it("phase 060: the text face shows the set code in the rarity's colour, neutral for tokens and unknown", () => {
    const view = renderCard({ ...bolt, imageKey: null });
    const mark = view.container.querySelector(".set-mark");
    expect(mark?.textContent).toBe("M10");
    expect(mark?.classList.contains("set-mark--C")).toBe(true);
    expect(mark?.getAttribute("title")).toBe("M10 · Common");
    cleanup();
    const token = renderCard({ ...bolt, imageKey: null, rarity: "T" }).container.querySelector(".set-mark");
    expect(token?.className.trim()).toBe("set-mark");
    expect(token?.getAttribute("title")).toBe("M10 · Token");
    cleanup();
    const noSet = renderCard({ ...bolt, imageKey: null, setCode: null, rarity: null });
    expect(noSet.container.querySelector(".set-mark")).toBeNull();
  });

  it("shows our card back for hidden cards, and for face-down cards while images are on", () => {
    const h = renderCard(hidden);
    expect(h.container.querySelector(".card__back")).not.toBeNull();
    expect(h.container.querySelector("img")).toBeNull();
    cleanup();
    const morph: CardState = { ...bears, faceDown: true, imageKey: null, name: "", typeLine: "Creature", text: "" };
    const m = renderCard(morph);
    expect(m.container.querySelector(".card__back")).not.toBeNull();
    expect(screen.getByText("face down")).toBeDefined();
    expect(m.container.querySelector(".card__stats .card__pt")?.textContent).toBe("2/2");
    cleanup();
    expect(renderCard(morph, false).container.querySelector(".card__back")).toBeNull();
  });

  it("keeps damage, counters and current P/T on an image", () => {
    const view = renderCard(bears);
    fireEvent.load(view.container.querySelector("img.card__image")!);
    expect(screen.getByText("1 damage")).toBeDefined();
    expect(screen.getByText("+1/+1 ×1")).toBeDefined();
    expect(view.container.querySelector(".card__stats .card__pt")).not.toBeNull();
    expect(view.container.querySelector(".card--tapped")).not.toBeNull();
  });
});

describe("counter names", () => {
  const counters = { "+1/+1": 2, Stun: 1, "First Strike": 1, Aegis: 3 };
  const badges = (view: { container: HTMLElement }) =>
    [...view.container.querySelectorAll(".badge--counter")].map((b) => b.textContent);

  it("are translated; names without a translation stay as Forge sends them", () => {
    const card = <Card card={{ ...bears, counters }} />;
    expect(badges(renderIn(card, "de"))).toEqual(["+1/+1 ×2", "Betäubung ×1", "Erstschlag ×1", "Aegis ×3"]);
    cleanup();
    expect(badges(renderIn(card))).toEqual(["+1/+1 ×2", "Stun ×1", "First strike ×1", "Aegis ×3"]);
  });
});

describe("card overlay on right-click (phase 048)", () => {
  it("opens the card large with its rules text and keywords until it is closed, instead of the browser's menu", () => {
    const view = renderCard(bears);
    const card = view.container.querySelector(".card")!;
    expect(fireEvent.contextMenu(card)).toBe(false); // the browser's menu stays shut
    const overlay = screen.getByRole("dialog", { name: bears.name! });
    expect(overlay.querySelector(".card-overlay__image")?.getAttribute("alt")).toBe(bears.name);
    if (bears.text) expect(overlay.querySelector(".card-overlay__rules")?.textContent).toBe(bears.text);
    expect([...overlay.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["Flying", "Ward 2"]);
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.contextMenu(card);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.contextMenu(card);
    fireEvent.click(view.container.ownerDocument.querySelector(".card-overlay-backdrop")!); // beside the card
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the text face without images, and nothing for a hidden card", () => {
    const view = renderCard(bolt, false);
    fireEvent.contextMenu(view.container.querySelector(".card")!);
    expect(screen.getByRole("dialog").querySelector(".card-overlay__text-face .card__name")?.textContent).toBe(
      "Lightning Bolt",
    );
    cleanup();
    const hiddenView = renderCard(hidden);
    expect(fireEvent.contextMenu(hiddenView.container.querySelector(".card")!)).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows Forge's current text with a switch to the printed one when the card gained abilities (phase 056)", () => {
    // The fixture's Grizzly Bears gained flying and ward: no printed text, a current one.
    const view = renderCard(bears);
    fireEvent.contextMenu(view.container.querySelector(".card")!);
    const overlay = screen.getByRole("dialog", { name: bears.name! });
    const rules = overlay.querySelector(".card-overlay__rules")?.textContent ?? "";
    expect(screen.getByRole("radio", { name: "Now" })).toHaveProperty("checked", true);
    expect(rules).toContain("Flying");
    expect(rules).toContain("Ward");
    fireEvent.click(screen.getByRole("radio", { name: "Printed" }));
    expect(overlay.querySelector(".card-overlay__rules")).toBeNull(); // Grizzly Bears has no printed text
  });

  it("has no switch when nothing changed, and says so when a card lost all its abilities (phase 056)", () => {
    renderCard(bolt);
    fireEvent.contextMenu(document.querySelector(".card")!);
    expect(screen.queryByRole("radiogroup", { name: "Card text" })).toBeNull();
    cleanup();
    renderCard({ ...bolt, currentText: null });
    fireEvent.contextMenu(document.querySelector(".card")!);
    expect(screen.getByText("No abilities right now.")).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Printed" }));
    expect(screen.getByRole("dialog").querySelector(".card-overlay__rules")?.textContent).toBe(bolt.text);
  });
});

describe("large preview", () => {
  it("closes when a clickable card is clicked (it may move away without a mouseleave)", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    const view = renderIn(
      <CardImagesProvider enabled>
        <Card card={bolt} onClick={onClick} />
      </CardImagesProvider>,
    );
    const button = view.container.querySelector(".card")!;
    fireEvent.mouseEnter(button);
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS));
    expect(screen.queryByRole("tooltip")).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("stays closed for the card that replaces a clicked one until the pointer moves", () => {
    vi.useFakeTimers();
    const table = (card: CardState) => (
      <LocaleProvider value="en">
        <CardImagesProvider enabled>
          <Card key={card.id} card={card} onClick={() => {}} />
        </CardImagesProvider>
      </LocaleProvider>
    );
    const view = render(table(bolt));
    const wait = () => act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10));
    const at = { clientX: 100, clientY: 100 };
    fireEvent.mouseEnter(view.container.querySelector(".card")!, at);
    fireEvent.click(view.container.querySelector(".card")!, { ...at, detail: 1 });

    // The next card is now under the resting pointer: the browser sends mouseenter without a movement.
    view.rerender(table(bears));
    const next = view.container.querySelector(".card")!;
    fireEvent.mouseEnter(next, at);
    wait();
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.mouseMove(next, { clientX: 100 + PREVIEW_MOVE_PX - 1, clientY: 100 });
    wait();
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseMove(next, { clientX: 100 + PREVIEW_MOVE_PX, clientY: 100 });
    wait();
    expect(screen.getByRole("tooltip").querySelector("img")?.getAttribute("alt")).toBe(bears.name);
  });

  it("shows the text face until the large image has loaded", () => {
    vi.useFakeTimers();
    const view = renderCard(bolt);
    fireEvent.mouseEnter(view.container.querySelector(".card")!);
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10));
    const preview = screen.getByRole("tooltip");
    expect(preview.querySelector(".card__name")?.textContent).toBe("Lightning Bolt");
    fireEvent.load(preview.querySelector("img")!);
    expect(preview.querySelector(".card__name")).toBeNull();
    expect(preview.querySelector(".card-preview__image--ready")).not.toBeNull();
  });

  it("lists the card's keywords with Forge's explanation beside the preview, towards the middle", () => {
    vi.useFakeTimers();
    const view = renderCard(bears);
    fireEvent.mouseEnter(view.container.querySelector(".card")!, { clientX: 10 });
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10));
    const list = screen.getByRole("region", { name: "Keywords" });
    expect(list.className).toContain("card-preview-keywords--right");
    expect([...list.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["Flying", "Ward 2"]);
    expect(list.querySelector("dd")?.textContent).toBe(bears.keywords[0]!.reminder);
    // The mana symbol in "Ward {2}" is drawn as a symbol chip.
    expect(list.querySelector("dt .mana-symbol")?.getAttribute("aria-label")).toBe("{2}");
  });

  it("explains an ability word of the card's text after Forge's keywords (phase 046)", () => {
    vi.useFakeTimers();
    const chocobo: CardState = {
      ...bears,
      name: "Sazh's Chocobo",
      text: "Landfall — Whenever a land you control enters, put a +1/+1 counter on this creature.",
    };
    const view = renderCard(chocobo);
    fireEvent.mouseEnter(view.container.querySelector(".card")!, { clientX: 10 });
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10));
    const list = screen.getByRole("region", { name: "Keywords" });
    expect([...list.querySelectorAll("dt")].map((d) => d.textContent)).toEqual([
      "Flying",
      "Ward 2",
      "Landfall ability word",
    ]);
    expect([...list.querySelectorAll("dd")].at(-1)?.textContent).toBe("Triggers whenever a land you control enters.");
  });

  it("shows no keyword list for a card without keywords", () => {
    vi.useFakeTimers();
    const view = renderCard(bolt);
    fireEvent.mouseEnter(view.container.querySelector(".card")!);
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10));
    expect(screen.getByRole("tooltip")).not.toBeNull();
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("opens after hovering a card and closes when the pointer leaves", () => {
    vi.useFakeTimers();
    const view = renderCard(bolt);
    const card = view.container.querySelector('[data-card-id="101"]')!;
    fireEvent.mouseEnter(card, { clientX: 10 });
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10);
    });
    const preview = screen.getByRole("tooltip");
    expect(preview.querySelector("img")?.getAttribute("src")).toMatch(new RegExp(`/img/${bolt.imageKey}$`));
    fireEvent.mouseLeave(card);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("shows the text face large when images are off, and nothing for hidden cards", () => {
    vi.useFakeTimers();
    const view = renderCard(bolt, false);
    fireEvent.mouseEnter(view.container.querySelector('[data-card-id="101"]')!);
    act(() => {
      vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10);
    });
    expect(screen.getByRole("tooltip").querySelector(".card__name")?.textContent).toBe("Lightning Bolt");
    cleanup();
    const h = renderCard(hidden);
    fireEvent.mouseEnter(h.container.querySelector('[data-card-id="202"]')!);
    act(() => {
      vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("Card images setting", () => {
  const noSocket: SocketFactory = () => ({
    readyState: 0,
    onopen: null,
    onclose: null,
    onerror: null,
    onmessage: null,
    send: () => {},
    close: () => {},
  });

  it("is on by default and stored in localStorage when switched", () => {
    expect(loadCardImagesSetting()).toBe(true);
    render(<App initialLocale="en" createSocket={noSocket} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("tab", { name: "Cards" }));
    const box = screen.getByRole("checkbox", { name: "Card images" });
    expect((box as HTMLInputElement).checked).toBe(true);
    fireEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(localStorage.getItem(CARD_IMAGES_KEY)).toBe("off");
    expect(loadCardImagesSetting()).toBe(false);
  });

  it("standard card art is off by default, stored when switched, and changes the image URLs", () => {
    expect(loadStandardArtSetting()).toBe(false);
    render(<App initialLocale="en" createSocket={noSocket} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("tab", { name: "Cards" }));
    const box = screen.getByRole("checkbox", { name: "Standard card art" });
    expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(box);
    expect(localStorage.getItem(STANDARD_ART_KEY)).toBe("on");
    expect(loadStandardArtSetting()).toBe(true);
  });

  it("card images use the standard art when the provider says so", () => {
    const view = renderIn(
      <CardImagesProvider enabled standardArt>
        <Card card={bolt} />
      </CardImagesProvider>,
    );
    expect(view.container.querySelector("img.card__image")?.getAttribute("src")).toBe(cardImageUrl(bolt, true));
  });
});

describe("only the artwork as a picture", () => {
  const renderArt = (card = bolt) =>
    renderIn(
      <CardImagesProvider enabled style="art">
        <Card card={card} />
      </CardImagesProvider>,
    ).container;

  it("draws the text face with the artwork in it, and without it when it fails to load", () => {
    const container = renderArt();
    const art = container.querySelector("img.card__art");
    // Always a regular printing, whatever "Standard card art" says.
    expect(art?.getAttribute("src")).toBe(`${cardImageUrl(bolt, true) ?? ""}&crop=art`);
    expect(container.querySelector("img.card__image")).toBeNull();
    expect(container.querySelector(".card__name")?.textContent).toBe(bolt.name);
    fireEvent.error(art!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".card__text")).not.toBeNull();
  });

  it("colours the frame as Forge reports it and keeps the text box without rules text", () => {
    const face = (card: CardState) => renderArt(card).querySelector<HTMLElement>(".card__face--art")!;
    expect(face(bolt).style.getPropertyValue("--frame")).toBe("var(--color-frame-r)");
    cleanup();
    const hybrid = face({ ...bolt, frameColors: "RW", text: "" });
    expect(hybrid.style.getPropertyValue("--frame")).toBe(
      "linear-gradient(90deg, var(--color-frame-r) 46%, var(--color-frame-w) 54%)",
    );
    expect(hybrid.querySelector(".card__text")).not.toBeNull();
    cleanup();
    expect(face({ ...bolt, frameColors: null }).style.getPropertyValue("--frame")).toBe("");
  });

  it("combines with the standard card art and shows no picture of hidden cards", () => {
    expect(cardImageUrl(bolt, true, "art")).toBe(`${cardImageUrl(bolt, true) ?? ""}&crop=art`);
    expect(renderArt(hidden).querySelector("img")).toBeNull();
  });

  it("the large preview shows the whole card", () => {
    vi.useFakeTimers();
    try {
      const container = renderArt();
      fireEvent.focus(container.querySelector(".card")!);
      act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS));
      expect(document.querySelector("img.card-preview__image")?.getAttribute("src")).toBe(cardImageUrl(bolt));
    } finally {
      vi.useRealTimers();
    }
  });

  it("setting: whole card by default, remembered, not available without images", () => {
    expect(loadCardImageStyle()).toBe("full");
    renderIn(<App initialLocale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("tab", { name: "Cards" }));
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Cards show" });
    fireEvent.change(select, { target: { value: "art" } });
    expect(select.value).toBe("art");
    expect(loadCardImageStyle()).toBe("art");
    fireEvent.click(screen.getByRole("checkbox", { name: "Card images" }));
    expect(select.disabled).toBe(true);
  });
});

describe("second face (phase 054)", () => {
  const werewolf = opponent!.battlefield[1]!; // transformed: its other face is the front

  it("marks a card with a second face on the table, not a face-down or ordinary one", () => {
    renderCard(werewolf);
    expect(screen.getByRole("img", { name: /second face/ })).not.toBeNull();
    cleanup();
    renderCard(bears);
    expect(screen.queryByRole("img", { name: /second face/ })).toBeNull();
    cleanup();
    renderCard({ ...werewolf, faceDown: true, imageKey: null });
    expect(screen.queryByRole("img", { name: /second face/ })).toBeNull();
  });

  it("shows both faces side by side in the preview, with the keywords of both", () => {
    vi.useFakeTimers();
    const view = renderCard(werewolf);
    fireEvent.mouseEnter(view.container.querySelector(".card")!, { clientX: 10 });
    act(() => void vi.advanceTimersByTime(PREVIEW_DELAY_MS + 10));
    const [current, other] = screen.getAllByRole("tooltip");
    expect(current!.className).toContain("card-preview--right");
    expect(current!.querySelector("img")?.getAttribute("alt")).toBe("Ulvenwald Behemoth");
    expect(other!.getAttribute("aria-label")).toBe("Other face");
    expect(other!.className).toContain("card-preview--other-right");
    expect(other!.querySelector("img")?.getAttribute("src")).toMatch(
      new RegExp(`/img/${werewolf.otherFace!.imageKey}$`),
    );
    expect(other!.querySelector(".card__name")?.textContent).toBe("Ulvenwald Captive"); // text face until loaded
    const list = screen.getByRole("region", { name: "Keywords" });
    expect(list.className).toContain("card-preview-keywords--beside-other");
    expect([...list.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["Defender"]);
  });

  it("shows the other face below the first in the overlay", () => {
    const view = renderCard(werewolf, false);
    fireEvent.contextMenu(view.container.querySelector(".card")!);
    const overlay = screen.getByRole("dialog", { name: "Ulvenwald Behemoth" });
    expect([...overlay.querySelectorAll(".card-overlay__name > span:first-child")].map((n) => n.textContent)).toEqual([
      "Ulvenwald Behemoth",
      "Ulvenwald Captive",
    ]);
    expect(overlay.querySelector(".card-overlay__other-heading")?.textContent).toBe("Other face");
  });
});
