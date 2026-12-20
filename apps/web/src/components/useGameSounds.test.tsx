import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { GameState } from "@forge-table/protocol";
import type { SoundPlayer } from "../audio/soundPlayer.ts";
import type { ButtonsState, OpenRequest } from "../game/reducer.ts";
import type { SoundKind } from "../game/sounds.ts";
import { LocaleProvider } from "../i18n/I18nContext.tsx";
import { fixtureState, requestFixture } from "../test/fixtures.ts";
import { ENGAGED_MS, useGameSounds } from "./useGameSounds.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const you = fixtureState.youId!;
const opponent = fixtureState.players.find((p) => p.id !== you)!.id;
const running: GameState = { ...fixtureState, gameOver: false, stack: [], turn: 3, activePlayerId: opponent };

function fakePlayer() {
  const played: SoundKind[] = [];
  const unlock = vi.fn();
  const player = { play: (k: SoundKind) => played.push(k), unlock } as unknown as SoundPlayer;
  return { player, played, unlock };
}

interface Props {
  game: GameState | null;
  request?: OpenRequest | null;
  buttons?: ButtonsState | null;
  winner?: string | null | undefined;
}

function setup(player: SoundPlayer, first: Props) {
  function Probe({ game, request = null, buttons = null, winner }: Props) {
    useGameSounds({
      player,
      game,
      buttons,
      request,
      answeredByClient: false,
      autoPassing: false,
      winner,
      youName: "Sam",
    });
    return null;
  }
  const view = render(
    <LocaleProvider value="en">
      <Probe {...first} />
    </LocaleProvider>,
  );
  return (next: Props) =>
    view.rerender(
      <LocaleProvider value="en">
        <Probe {...next} />
      </LocaleProvider>,
    );
}

const question = (id: number): OpenRequest => ({
  requestId: id,
  request: requestFixture("choose").request,
  submitted: false,
  error: null,
});

describe("useGameSounds (phase 048)", () => {
  it("the first state of a game in this tab plays nothing, later turns once each", () => {
    const { player, played } = fakePlayer();
    const rerender = setup(player, { game: null });
    rerender({ game: running });
    expect(played).toEqual([]);
    rerender({ game: { ...running, turn: 4, activePlayerId: you } });
    rerender({ game: { ...running, turn: 4, activePlayerId: you, phase: "MAIN1" } });
    rerender({ game: { ...running, turn: 5, activePlayerId: opponent } });
    expect(played).toEqual(["yourTurn", "theirTurn"]);
  });

  it("attention only when the player has not clicked for a moment", () => {
    vi.useFakeTimers();
    const { player, played, unlock } = fakePlayer();
    const rerender = setup(player, { game: running });
    fireEvent.pointerDown(window);
    rerender({ game: running, request: question(1) });
    expect(played).toEqual([]); // just clicked: watching
    vi.advanceTimersByTime(ENGAGED_MS + 1);
    rerender({ game: running, request: question(2) });
    expect(played).toEqual(["attention"]);
    expect(unlock).toHaveBeenCalled();
  });

  it("win or lose once when the game ends", () => {
    const { player, played } = fakePlayer();
    const rerender = setup(player, { game: running });
    rerender({ game: { ...running, gameOver: true }, winner: "Sam" });
    rerender({ game: { ...running, gameOver: true }, winner: "Sam" });
    expect(played).toEqual(["win"]);
  });
});
