import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_MESSAGE_TYPES } from "@/features/game/constants/websocket-types";
import { mountHook } from "@/hooks/testing/mountHook";
import { gameMessages } from "@/services/websocketMessageDispatcher";
import { useOpponentConnection, usePlayerConnections } from "./useOpponentConnection";

const OPPONENT = 2;

vi.mock("../contexts/LiveGameContext", () => ({
  useLiveGame: () => ({ gameEnded: false, opponent: { id: OPPONENT }, sendMessage: () => true, spectating: false }),
}));
vi.mock("sonner", () => ({ toast: { error: () => {} } }));

const opponentLeft = () =>
  act(() =>
    gameMessages.dispatch({
      type: GAME_MESSAGE_TYPES.PLAYER_CONNECTION,
      data: { userId: OPPONENT, connected: false, seq: 1, goneForMs: 0, claimAfterMs: 30_000 },
    })
  );
/** Second by second, so every tick gets its own render */
const wait = (ms: number) => {
  for (let passed = 0; passed < ms; passed += 1_000) act(() => vi.advanceTimersByTime(1_000));
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the opponent away from the board", () => {
  it("shows them away after the grace, then counts down to the claim", () => {
    const rail = mountHook(() => useOpponentConnection({ bothMoved: true }), undefined);
    opponentLeft();
    wait(2_000);
    expect(rail.result.current).toMatchObject({ opponentAway: false, claimInSeconds: null });
    wait(1_000);
    expect(rail.result.current).toMatchObject({ opponentAway: true, claimInSeconds: 27 });
    wait(1_000);
    expect(rail.result.current.claimInSeconds).toBe(26);
    wait(25_000);
    expect(rail.result.current.claimInSeconds).toBe(1);
    wait(1_000);
    expect(rail.result.current.claimInSeconds).toBe(0);
    wait(60_000);
    expect(rail.result.current).toMatchObject({ opponentAway: true, claimInSeconds: 0 });
    rail.unmount();
  });

  it("renders the rail only while the countdown changes", () => {
    let renders = 0;
    const rail = mountHook(() => {
      renders++;
      return useOpponentConnection({ bothMoved: true });
    }, undefined);
    opponentLeft();
    wait(30_000);
    expect(rail.result.current.claimInSeconds).toBe(0);
    renders = 0;
    wait(120_000);
    expect(renders).toBe(0);
    rail.unmount();
  });

  it("renders the board only when who is away changes", () => {
    let renders = 0;
    const boardSide = mountHook(() => {
      renders++;
      return usePlayerConnections({ countdown: false }).statusOf(OPPONENT).away;
    }, undefined);
    opponentLeft();
    renders = 0;
    wait(2_000);
    expect(boardSide.result.current).toBe(false);
    expect(renders).toBe(0);
    wait(1_000);
    expect(boardSide.result.current).toBe(true);
    expect(renders).toBe(1);
    wait(120_000);
    expect(boardSide.result.current).toBe(true);
    expect(renders).toBe(1);

    act(() =>
      gameMessages.dispatch({
        type: GAME_MESSAGE_TYPES.PLAYER_CONNECTION,
        data: { userId: OPPONENT, connected: true, seq: 2 },
      })
    );
    expect(boardSide.result.current).toBe(false);
    boardSide.unmount();
  });
});
