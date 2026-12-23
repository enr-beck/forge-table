import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ClientAction, PassUntilState } from "@forge-table/protocol";
import { OK_LOCK_MS, PromptBar } from "./PromptBar.tsx";
import { renderIn } from "../test/render.tsx";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import type { ButtonsState, TipState } from "../game/reducer.ts";
import { fixtureState } from "../test/fixtures.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const buttons: ButtonsState = {
  okLabel: "Attack",
  cancelLabel: "No attack",
  okEnabled: true,
  cancelEnabled: false,
  focusOk: true,
  autoPay: false,
  autoPass: false,
  autoEndMain: false,
  question: false,
  mulligan: null,
  attack: false,
  block: false,
};

function setup(b: ButtonsState | null = buttons) {
  const onAction = vi.fn<(a: ClientAction) => void>();
  renderIn(
    <PromptBar
      prompt={{ text: "Declare attackers.", cardId: null, priority: false, shownCard: null, canRemember: false }}
      buttons={b}
      onAction={onAction}
    />,
  );
  return { onAction };
}

describe("PromptBar tip", () => {
  const spell: TipState = { kind: "spell", cardId: 101, cardName: "Shock", ability: null };
  const bar = (canTip: boolean, tip: TipState | null = null, phase = "MAIN2") => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(<PromptBar prompt={null} buttons={buttons} tip={tip} canTip={canTip} phase={phase} onAction={onAction} />);
    return { onAction, button: screen.getByRole<HTMLButtonElement>("button", { name: "Tip" }) };
  };

  it("asks only when the gateway offers it", () => {
    const { onAction, button } = bar(true);
    fireEvent.click(button);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "askTip" });
  });

  it("is off otherwise, and while a tip is shown", () => {
    expect(bar(false).button.disabled).toBe(true);
    cleanup();
    expect(bar(true, spell).button.disabled).toBe(true);
  });

  it.each([
    [spell, "MAIN1", "Tip: cast Shock."],
    [{ ...spell, kind: "land", cardName: "Mountain" } as const, "MAIN1", "Tip: play Mountain as your land."],
    [
      { kind: "pass", cardId: null, cardName: null, ability: null } as const,
      "MAIN2",
      "Tip: play nothing more and pass.",
    ],
    [{ kind: "pass", cardId: null, cardName: null, ability: null } as const, "MAIN1", /ask again in main phase 2/],
    [{ kind: "none", cardId: null, cardName: null, ability: null } as const, "MAIN1", /no answer/],
    [
      { ...spell, kind: "ability", ability: "Draw a card. " } as const,
      "MAIN2",
      "Tip: use an ability of Shock: Draw a card.",
    ],
  ] satisfies [TipState, string, string | RegExp][])("says what %o means", (tip, phase, text) => {
    bar(true, tip, phase);
    expect(screen.getByText(text)).toBeDefined();
  });
});

describe("PromptBar", () => {
  it("shows Forge's prompt and button labels", () => {
    setup();
    expect(screen.getByText("Declare attackers.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Attack" })).toBeDefined();
  });

  it("ok/cancel send actions; disabled buttons cannot be clicked", () => {
    const { onAction } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Attack" }));
    expect(onAction).toHaveBeenCalledWith({ kind: "ok" });
    const cancel = screen.getByRole<HTMLButtonElement>("button", { name: "No attack" });
    expect(cancel.disabled).toBe(true);
  });

  it("ignores the second click of a double click on OK, also when the next prompt is already there", () => {
    vi.useFakeTimers();
    const { onAction } = setup({ ...buttons, cancelEnabled: true });
    const ok = screen.getByRole("button", { name: "Attack" });
    fireEvent.click(ok);
    vi.advanceTimersByTime(OK_LOCK_MS - 1);
    fireEvent.click(ok);
    expect(onAction).toHaveBeenCalledTimes(1);
    // only OK is locked
    fireEvent.click(screen.getByRole("button", { name: "No attack" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "cancel" });

    vi.advanceTimersByTime(1);
    fireEvent.click(ok);
    expect(onAction).toHaveBeenCalledTimes(3);
    expect(onAction).toHaveBeenLastCalledWith({ kind: "ok" });
  });

  it("focuses the button Forge asks for", () => {
    setup();
    expect(document.activeElement?.textContent).toBe("Attack");
    cleanup();
    setup({ ...buttons, cancelEnabled: true, focusOk: false });
    expect(document.activeElement?.textContent).toBe("No attack");
  });

  it("falls back to translated labels", () => {
    setup({ ...buttons, okLabel: null, cancelLabel: null });
    expect(screen.getByRole("button", { name: "OK" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
  });

  it("has no own undo button (Forge labels its second button Undo when it can undo)", () => {
    setup({ ...buttons, cancelLabel: "Undo (1)", cancelEnabled: true });
    expect(screen.getAllByRole("button", { name: /undo/i })).toHaveLength(1);
  });

  it("Forge's plain priority prompt becomes a short sentence, its text the tooltip", () => {
    const text = "Priority: Alex\nTurn: 3 (Alex)  [Night]\nPhase: Main phase\nStack: Empty";
    const bar = (hasPriority: boolean) => (
      <PromptBar
        prompt={{ text, cardId: null, priority: true, shownCard: null, canRemember: false }}
        buttons={buttons}
        hasPriority={hasPriority}
        onAction={() => {}}
      />
    );
    renderIn(bar(true));
    expect(screen.getByText("You have priority.").title).toBe(text);
    expect(screen.queryByText(/Stack: Empty/)).toBeNull();
    // Passed: Forge's prompt still stands, but it is the opponent's turn to act.
    cleanup();
    renderIn(bar(false));
    expect(screen.queryByText("You have priority.")).toBeNull();
    expect(screen.getByText("Waiting …")).toBeDefined();
  });
});

describe("declaring attackers (buttons.attack)", () => {
  const attack: ButtonsState = {
    ...buttons,
    okLabel: "OK",
    cancelLabel: "Alpha Strike",
    cancelEnabled: true,
    attack: true,
  };
  const bar = (b: ButtonsState, attackers: number, priority = false) => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(
      <PromptBar
        prompt={{ text: "Select creatures to attack.", cardId: null, priority, shownCard: null, canRemember: false }}
        buttons={b}
        attackers={attackers}
        onAction={onAction}
      />,
    );
    return onAction;
  };
  const passTurn = () => screen.getByRole<HTMLButtonElement>("button", { name: "Pass until end of turn" });

  it("without attackers: OK means no attack, and the turn can be passed", () => {
    const onAction = bar(attack, 0);
    fireEvent.click(screen.getByRole("button", { name: "Don't attack" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "ok" });
    fireEvent.click(screen.getByRole("button", { name: "Attack with everything" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "cancel" });
    fireEvent.click(passTurn());
    expect(onAction).toHaveBeenLastCalledWith({ kind: "passUntilEndOfTurn" });
  });

  it("with attackers: OK attacks with them, Cancel takes them back", () => {
    bar(attack, 2);
    expect(screen.getByRole("button", { name: "Attack (2)" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Take all back" })).toBeDefined();
    expect(passTurn().disabled).toBe(true);
  });

  it("declaring blockers: OK says whether you block", () => {
    const block: ButtonsState = { ...attack, cancelLabel: "Cancel", cancelEnabled: false, attack: false, block: true };
    const onAction = vi.fn<(a: ClientAction) => void>();
    const bar = (blockers: number) => (
      <PromptBar prompt={null} buttons={block} blockers={blockers} onAction={onAction} />
    );
    renderIn(bar(0));
    fireEvent.click(screen.getByRole("button", { name: "Don't block" }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: "ok" });
    expect(passTurn().disabled).toBe(false);
    cleanup();
    renderIn(bar(1));
    expect(screen.getByRole("button", { name: "Block (1)" })).toBeDefined();
    expect(passTurn().disabled).toBe(true);
  });

  it("passing the turn is off at other questions, on with priority and while waiting", () => {
    bar({ ...attack, attack: false }, 0);
    expect(passTurn().disabled).toBe(true);
    cleanup();
    bar({ ...attack, attack: false }, 0, true);
    expect(passTurn().disabled).toBe(false);
    cleanup();
    bar({ ...attack, attack: false, okEnabled: false, cancelEnabled: false }, 0);
    expect(passTurn().disabled).toBe(false);
  });
});

describe("yes/no question (buttons.question)", () => {
  const question: ButtonsState = {
    ...buttons,
    okLabel: "Yes",
    cancelLabel: "No",
    cancelEnabled: true,
    focusOk: false,
    question: true,
    mulligan: null,
  };

  it("is asked in the middle of the table, not in the prompt box", () => {
    const { onAction } = setup(question);
    const dialog = screen.getByRole("dialog", { name: "Declare attackers." });
    const box = screen.getByRole("region", { name: "prompt" });
    expect(within(box).queryByText("Declare attackers.")).toBeNull();
    expect(within(box).queryByRole("button", { name: "Yes" })).toBeNull();
    expect(document.activeElement?.textContent).toBe("No"); // Forge's default answer
    fireEvent.click(within(dialog).getByRole("button", { name: "No" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "cancel" });
  });

  it("a click on Yes sends OK; other prompts open no dialog", () => {
    const { onAction } = setup(question);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "ok" });
    cleanup();
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("PromptBar mana symbols", () => {
  it("draws {…} in Forge's prompt as mana symbols", () => {
    renderIn(
      <PromptBar
        prompt={{ text: "Pay Mana Cost: {1}{R}", cardId: 7, priority: false, shownCard: null, canRemember: false }}
        buttons={null}
        onAction={() => {}}
      />,
    );
    expect(screen.getByText(/Pay Mana Cost:/)).toBeDefined();
    const generic = screen.getByLabelText("{1}");
    expect(generic.classList.contains("mana-symbol--generic")).toBe(true);
    expect(screen.getByLabelText("{R}").classList.contains("mana-symbol--r")).toBe(true);
  });
});

describe("PromptBar question about a card that is not on the table", () => {
  it("shows the card in the question box, e.g. the card an explore revealed (phase 046)", () => {
    const opt = {
      ...fixtureState.players[0]!.hand[0]!,
      id: 130,
      zone: "library" as const,
      name: "Opt",
      text: "Scry 1. Draw a card.",
    };
    renderIn(
      <PromptBar
        prompt={{
          text: "[Explore] Put Opt in your graveyard?",
          cardId: 130,
          priority: false,
          shownCard: opt,
          canRemember: false,
        }}
        buttons={{ ...buttons, okLabel: "Yes", cancelLabel: "No", cancelEnabled: true, question: true }}
        onAction={() => {}}
      />,
    );
    const box = screen.getByRole("dialog");
    expect(within(box).getByText("[Explore] Put Opt in your graveyard?")).toBeDefined();
    expect(box.querySelector('.prompt-question__card [data-card-id="130"]')).not.toBeNull();
  });
});

describe("PromptBar phase 047", () => {
  const priorityPrompt = { text: "Priority: you", cardId: null, priority: true, shownCard: null, canRemember: false };
  const passButtons: ButtonsState = { ...buttons, okLabel: "OK", cancelLabel: "End turn", cancelEnabled: true };

  it("shows only Pass until end of turn while somebody else has priority", () => {
    renderIn(<PromptBar prompt={priorityPrompt} buttons={passButtons} hasPriority={false} onAction={() => {}} />);
    expect(screen.queryByRole("button", { name: "OK" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tip" })).toBeNull();
    expect(screen.getByRole("button", { name: "Pass until end of turn" })).toBeDefined();
  });

  it("offers to skip a card for this turn and lists the skipped ones", () => {
    const onSkip = vi.fn();
    const onUnskip = vi.fn();
    const card = fixtureState.players[1]!.battlefield[0]!;
    const other = { ...card, id: 999, name: "Other" };
    renderIn(
      <PromptBar
        prompt={priorityPrompt}
        buttons={passButtons}
        hasPriority
        skipOffers={[card]}
        skipped={[other]}
        onSkip={onSkip}
        onUnskip={onUnskip}
        onAction={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: `Skip this turn: ${card.name}` }));
    expect(onSkip).toHaveBeenCalledWith(card.id);
    fireEvent.click(screen.getByRole("button", { name: "Stop for Other again" }));
    expect(onUnskip).toHaveBeenCalledWith(999);
  });

  it("a yes/no question closes once answered and comes back with new buttons", () => {
    const question: ButtonsState = {
      ...buttons,
      okLabel: "Yes",
      cancelLabel: "No",
      cancelEnabled: true,
      question: true,
    };
    const prompt = { text: "Pay 2 life?", cardId: null, priority: false, shownCard: null, canRemember: false };
    const { rerender } = renderIn(<PromptBar prompt={prompt} buttons={question} onAction={() => {}} />);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yes" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(
      <LocaleProvider value="en">
        <PromptBar prompt={prompt} buttons={{ ...question }} onAction={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.getByRole("dialog")).toBeDefined();
  });
});

describe("PromptBar: always yes / no (phase 076)", () => {
  const ask = (canRemember: boolean) => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(
      <PromptBar
        prompt={{ text: "Gain 1 life?", cardId: null, priority: false, shownCard: null, canRemember }}
        buttons={{ ...buttons, okLabel: "Yes", cancelLabel: "No", cancelEnabled: true, question: true }}
        onAction={onAction}
      />,
    );
    return onAction;
  };

  it("answers and closes the question with one click", () => {
    const onAction = ask(true);
    fireEvent.click(screen.getByRole("button", { name: "Always no" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "alwaysAnswer", yes: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is not offered for other questions", () => {
    ask(false);
    expect(screen.queryByRole("button", { name: "Always yes" })).toBeNull();
  });
});

describe("PromptBar: pass until a phase (phase 076)", () => {
  const you = fixtureState.players.find((p) => p.id === fixtureState.youId)!;
  const sam = { ...you, id: 8, name: "Sam", out: false };
  const kim = { ...you, id: 9, name: "Kim", out: true };
  const priority = { text: "Priority: you", cardId: null, priority: true, shownCard: null, canRemember: false };
  const show = (passUntil: PassUntilState | null, b: ButtonsState) => {
    const onAction = vi.fn<(a: ClientAction) => void>();
    renderIn(
      <PromptBar
        prompt={passUntil ? { ...priority, text: "Yielding", priority: false } : priority}
        buttons={b}
        hasPriority
        game={{ players: [you, sam, kim], youId: you.id, passUntil }}
        onAction={onAction}
      />,
    );
    return onAction;
  };

  it("offers each phase of every player who is still in the game", () => {
    const onAction = show(null, buttons);
    fireEvent.click(screen.getByRole("button", { name: "Pass until …" }));
    expect(screen.queryByRole("button", { name: "End step (Kim)" })).toBeNull();
    expect(screen.getByRole("button", { name: "Upkeep (you)" })).toBeDefined();
    const target = screen.getByRole("button", { name: "End step (Sam)" });
    fireEvent.mouseEnter(target);
    expect(screen.getByText("Pass until: End step (Sam)")).toBeDefined();
    fireEvent.click(target);
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "passUntil", playerId: 8, phase: "END_OF_TURN" });
    expect(screen.queryByRole("button", { name: "End step (Sam)" })).toBeNull();
  });

  it("says what Forge passes for and can end it", () => {
    const passing = { ...buttons, okEnabled: false, cancelEnabled: false };
    const onAction = show({ playerId: 8, phase: "END_OF_TURN" }, passing);
    expect(screen.getByText("Passing until: End step (Sam)")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Stop passing" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith({ kind: "stopPassUntil" });
  });
});
