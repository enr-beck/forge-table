import type { CardState, GameState } from "@forge-table/protocol";
import type { ButtonsState, PromptState, SelectionState } from "../game/reducer.ts";
import { AUTO_DEFAULTS, type AutoSettings } from "../game/autoSettings.ts";
import type { MessageKey } from "../i18n/index.ts";

/**
 * The tutorial (phase 080): Forge's practice game "How to Play" (res/tutorial/HowToPlay.pzl), explained at our table.
 * Forge plays the game and decides what is possible. This file only looks at what Forge asks right now and picks the
 * note that explains it, so it never has to keep up with the game: whatever the player does, the note fits.
 */

/** The practice game's puzzle id on the gateway (Puzzles.TUTORIAL_ID). */
export const TUTORIAL_ID = "HowToPlay";

/**
 * Cards of the practice game, by Forge's English names, which cards keep in every language. The texts name them by the
 * placeholders {goblin}, {giant}, …; TutorialCoach fills in the names shown at the table (setting "Card names").
 */
const GOBLIN = "Raging Goblin";
const GIANT = "Hill Giant";
const BRIGAND = "Goblin Brigand";
const CARDS = { goblin: GOBLIN, giant: GIANT, brigand: BRIGAND, mountain: "Mountain" };

/** The placeholders for the cards' names, each through `shown` (the name shown for an English one). */
export function cardParams(shown: (name: string) => string): Record<string, string> {
  return Object.fromEntries(Object.entries(CARDS).map(([key, name]) => [key, shown(name)]));
}

/** What the opponent starts with in the practice game. */
const OPPONENT_LIFE = 5;

/** Parts of the table a note can point at (CSS selectors). */
export const AREAS = {
  you: ".player-area--you .avatar",
  opponent: ".player-area--opponent .avatar",
  hand: ".player-area--you .hand",
  battlefield: ".player-area--you .battlefield",
  piles: ".player-area--you .zones",
  phases: ".phase-bar",
  prompt: ".prompt-bar",
  ok: ".prompt-bar .button--primary",
  stack: ".stack",
} as const;
export type Area = keyof typeof AREAS;

export interface TutorialNote {
  readonly title: MessageKey;
  readonly text: MessageKey;
  readonly params: Readonly<Record<string, string | number>>;
  /** What to do now; null while there is nothing to do. */
  readonly todo: MessageKey | null;
  /** Which of the LESSONS this belongs to, from 1; null = none. */
  readonly lesson: number | null;
  readonly cardIds: readonly number[];
  readonly areas: readonly Area[];
}

/** Land, spell, attack, end of turn, block, win. */
export const LESSONS = 6;

/** The tour of the table before the first move. */
export const TOUR: readonly TutorialNote[] = [
  tour("players", ["you", "opponent"]),
  tour("hand", ["hand"]),
  tour("battlefield", ["battlefield"]),
  tour("piles", ["piles"]),
  tour("phases", ["phases"]),
  tour("prompt", ["prompt"]),
];

function tour(name: "players" | "hand" | "battlefield" | "piles" | "phases" | "prompt", areas: Area[]): TutorialNote {
  return {
    title: `tutorial.tour.${name}.title`,
    text: `tutorial.tour.${name}.text`,
    params: {},
    todo: null,
    lesson: null,
    cardIds: [],
    areas,
  };
}

/** The note for what Forge asks now; null between two questions (the last note then stays). */
export function noteFor(
  game: GameState,
  prompt: PromptState | null,
  buttons: ButtonsState | null,
  selection: SelectionState | null,
): TutorialNote | null {
  const me = game.players.find((p) => p.id === game.youId);
  const opponent = game.players.find((p) => p.id !== game.youId);
  if (game.gameOver || me === undefined || opponent === undefined) return null;
  const named = (cards: readonly CardState[], name: string) => cards.filter((c) => c.name === name);
  const goblin = named(me.battlefield, GOBLIN);
  const giant = named(me.battlefield, GIANT);
  const brigand = named(opponent.battlefield, BRIGAND);
  const ids = (cards: readonly CardState[]) => cards.map((c) => c.id);
  const actionable = new Set(selection?.actionableIds ?? []);
  const params = { you: me.life, opponent: opponent.life };
  const firstTurn = game.turn <= 1;
  const ownTurn = game.activePlayerId === game.youId;
  const attacking = new Set(game.combat?.attackers.map((a) => a.attackerId));

  if (buttons?.autoPay && buttons.okEnabled) {
    return note("pay", 2, params, ids(me.battlefield.filter((c) => actionable.has(c.id))), []);
  }
  if (buttons?.attack) {
    if (attacking.size > 0) return note("attackConfirm", firstTurn ? 3 : 6, params, [], ["ok"]);
    return firstTurn && goblin.length > 0
      ? note("attackFirst", 3, params, ids(goblin), [])
      : note("attackAll", 6, params, ids([...goblin, ...giant].filter((c) => !c.tapped)), []);
  }
  if (buttons?.block) {
    const blocked = game.combat?.attackers.some((a) => a.blockerIds.length > 0) ?? false;
    if (blocked) return note("blockConfirm", 5, params, [], ["ok"]);
    return note("block", 5, params, ids(giant), []);
  }
  if (prompt?.priority === true && me.hasPriority && buttons?.okEnabled) {
    // The client passes this one itself in a moment (tutorialAuto): a note would only flash up.
    if (buttons.autoPass && tutorialAuto(game).autoPass) return null;
    if (game.stack.length > 0) return note("stack", 2, params, [], ["stack", "ok"]);
    if (ownTurn && (game.phase === "MAIN1" || game.phase === "MAIN2")) {
      const playable = me.hand.filter((c) => actionable.has(c.id));
      const lands = playable.filter((c) => c.typeLine?.includes("Land"));
      if (lands.length > 0) return note(firstTurn ? "land" : "landAgain", firstTurn ? 1 : 6, params, ids(lands), []);
      if (playable.length > 0) return note("cast", 2, params, ids(playable), []);
      if (game.phase === "MAIN2") {
        const hit = opponent.life < OPPONENT_LIFE;
        const lost = firstTurn && named(me.graveyard, GOBLIN).length > 0;
        return note(lost ? "endTurnBlocked" : hit ? "endTurnHit" : "endTurn", firstTurn ? 4 : 6, params, [], ["ok"]);
      }
      if (firstTurn) return note("toCombat", 3, params, [], ["ok"]);
      return note(brigand.length === 0 ? "toCombatBlocked" : "toCombatAgain", 6, params, [], ["ok"]);
    }
    return note("goOn", ownTurn ? null : 5, params, [], ["ok"]);
  }
  if (!ownTurn && game.activePlayerId !== null) {
    return { ...note("opponentTurn", 5, params, [], ["phases"]), todo: null };
  }
  return null;
}

type StepName =
  | "land"
  | "landAgain"
  | "cast"
  | "pay"
  | "stack"
  | "toCombat"
  | "toCombatBlocked"
  | "toCombatAgain"
  | "attackFirst"
  | "attackAll"
  | "attackConfirm"
  | "endTurn"
  | "endTurnHit"
  | "endTurnBlocked"
  | "opponentTurn"
  | "block"
  | "blockConfirm"
  | "goOn";

function note(
  name: StepName,
  lesson: number | null,
  params: TutorialNote["params"],
  cardIds: readonly number[],
  areas: readonly Area[],
): TutorialNote {
  return {
    title: `tutorial.${name}.title`,
    text: `tutorial.${name}.text`,
    todo: name === "opponentTurn" ? null : `tutorial.${name}.todo`,
    params,
    lesson,
    cardIds,
    areas,
  };
}

/**
 * What the client clicks for the player in the practice game, whatever the settings say: paying and passing are what
 * it teaches. Once the first spell has resolved, passes with nothing to do are skipped as in a normal game.
 */
export function tutorialAuto(game: GameState): AutoSettings {
  const learned = game.players.some((p) => p.id === game.youId && !p.hand.some((c) => c.name === GOBLIN));
  return { ...AUTO_DEFAULTS, autoPay: false, autoPass: learned && game.stack.length === 0, autoEndMain: false };
}
