import { act } from "react";
import { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_MESSAGE_TYPES } from "@/features/game/constants/websocket-types";
import { useClock } from "@/features/game/hooks/useClock";
import { formatClock } from "@/features/game/utils/time-formatter";
import { mountHook } from "@/hooks/testing/mountHook";
import { gameMessages } from "@/services/websocketMessageDispatcher";
import { useLiveGameMessages } from "./useLiveGameMessages";

const board = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => board.current,
}));
vi.mock("@/features/game/contexts/GameNavigationContext", () => ({
  useGameNavigation: () => ({ goToLastMove: () => {} }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({
  useChessSound: () => ({ playSound: () => {}, playSoundForMove: () => {} }),
}));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));
vi.mock("sonner", () => ({ toast: { error: () => {} } }));

const WHITE_ID = 1;
const BLACK_ID = 2;
const STABLE = { setGameEnded: () => {}, setRatingChanges: () => {}, requestSync: () => {}, turnStartedAtRef: { current: null } };

/**
 * White (user 1) in a 3+2 game after 1. e4 e5, as CurrentGameBoard wires it:
 * the server's messages feed both clocks, and the side to move's runs
 */
const setup = () => {
  const chess = new Chess();
  chess.loadPgn("1. e4 e5");
  board.current = {
    chessRef: { current: chess },
    cgRef: { current: { set: vi.fn(), playPremove: vi.fn(), cancelMove: vi.fn(), cancelPremove: vi.fn() } },
    color: "white",
    setTurn: () => [],
    inputLockedRef: { current: false },
    setInputLocked: () => {},
  };
  const timeouts = vi.fn();
  const game = mountHook(
    ({ turn }: { turn: "white" | "black" }) => {
      const live = useLiveGameMessages(STABLE);
      const clock = (side: "white" | "black") => ({
        startingTime: 180,
        isActive: live.clockRunning && turn === side,
        serverTimeLeft: side === "white" ? live.whiteTimeLeft : live.blackTimeLeft,
        serverSync: live.clockSync?.[side],
        onTimeout: () => timeouts(side),
      });
      return {
        white: formatClock(useClock(clock("white")).time),
        black: formatClock(useClock(clock("black")).time),
        sync: live.clockSync,
      };
    },
    { turn: "white" }
  );
  const receive = (type: string, message: object) => act(() => gameMessages.dispatch({ type, ...message }));
  receive(GAME_MESSAGE_TYPES.INITIAL_GAME_STATE, {
    data: { pgn: "1. e4 e5", isFinished: false, clockRunning: true, whiteTimeLeft: 180_000, blackTimeLeft: 180_000 },
  });
  const move = (userId: number, lan: string, whiteTimeLeft: number, blackTimeLeft: number) => {
    // A move of this player's is on the board before the server confirms it
    if (userId === WHITE_ID) chess.move(lan);
    const after = new Chess(chess.fen());
    if (userId !== WHITE_ID) after.move(lan);
    receive(GAME_MESSAGE_TYPES.MOVE, {
      move: { lan },
      userId,
      fen: after.fen(),
      clockRunning: true,
      whiteTimeLeft,
      blackTimeLeft,
    });
  };
  return { game, chess, move, receive, timeouts };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("live clocks", () => {
  it("shows the increment when it equals the time the move took", () => {
    const { game, move } = setup();
    act(() => vi.advanceTimersByTime(2_000));
    expect(game.result.current.white).toBe("2:58");

    // Two seconds spent, two seconds added: the server's time for White is
    // the 3:00 it already sent
    game.rerender({ turn: "black" });
    move(WHITE_ID, "g1f3", 180_000, 180_000);
    expect(game.result.current.white).toBe("3:00");
    game.unmount();
  });

  it("leaves the opponent's running clock alone when this player's move is confirmed", () => {
    const { game, move } = setup();
    game.rerender({ turn: "black" });
    act(() => vi.advanceTimersByTime(1_000));
    // Black's clock started here when the move was played, before the server said so
    move(WHITE_ID, "g1f3", 180_000, 180_000);
    expect(game.result.current.black).toBe("2:59");
    game.unmount();
  });

  it("puts a clock back when a takeback or a resync sends the time it had", () => {
    const { game, receive } = setup();
    act(() => vi.advanceTimersByTime(5_000));
    expect(game.result.current.white).toBe("2:55");

    receive(GAME_MESSAGE_TYPES.TAKEBACK, {
      fen: new Chess().fen(),
      pgn: "",
      moveNumber: 0,
      clockRunning: true,
      whiteTimeLeft: 180_000,
      blackTimeLeft: 180_000,
    });
    expect(game.result.current.white).toBe("3:00");

    act(() => vi.advanceTimersByTime(5_000));
    receive(GAME_MESSAGE_TYPES.INITIAL_GAME_STATE, {
      data: { pgn: "", isFinished: false, clockRunning: true, whiteTimeLeft: 180_000, blackTimeLeft: 180_000 },
    });
    expect(game.result.current.white).toBe("3:00");
    game.unmount();
  });

  it("only resets the clock that was given time", () => {
    const { game, receive } = setup();
    act(() => vi.advanceTimersByTime(5_000));
    receive(GAME_MESSAGE_TYPES.TIME_ADDED, {
      userId: WHITE_ID,
      color: "black",
      addedMs: 15_000,
      whiteTimeLeft: 175_000,
      blackTimeLeft: 195_000,
    });
    act(() => vi.advanceTimersByTime(1_000));
    expect(game.result.current.white).toBe("2:54");
    expect(game.result.current.black).toBe("3:15");
    game.unmount();
  });

  it("counts every server update, for the timeout report that waits for one", () => {
    const { game, move } = setup();
    const before = game.result.current.sync;
    move(WHITE_ID, "g1f3", 180_000, 180_000);
    const afterWhite = game.result.current.sync;
    expect(afterWhite).not.toBe(before);
    expect(afterWhite.white).toBe(before.white + 1);
    expect(afterWhite.black).toBe(before.black);

    move(BLACK_ID, "b8c6", 180_000, 180_000);
    expect(game.result.current.sync.black).toBe(afterWhite.black + 1);
    game.unmount();
  });
});
