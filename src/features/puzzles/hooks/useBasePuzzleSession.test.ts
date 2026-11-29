import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "../testing/mountHook";
import type { Puzzle, PuzzleCheckResult } from "../types/puzzle.types";
import { useBasePuzzleSession } from "./useBasePuzzleSession";

// The session mounted for real over a stand-in board: what it does is read
// from what it tells the board, and from the requests it sends
const mocks = vi.hoisted(() => ({
  cg: { set: vi.fn(), move: vi.fn(), setAutoShapes: vi.fn() },
  chessRef: { current: null as unknown },
  /** The feed's first page per theme; a theme without one is still loading */
  feeds: {} as Record<string, unknown[] | undefined>,
  reveal: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@clerk/clerk-react", () => ({ useAuth: () => ({ userId: "user_1" }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, info: () => {} } }));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({
    chessRef: mocks.chessRef,
    cgRef: { current: mocks.cg },
    inputLockedRef: { current: false },
    setOrientation: () => {},
  }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({ useChessSound: () => ({ playSound: () => {} }) }));
vi.mock("../services/puzzle.service", () => ({
  puzzleService: { reveal: mocks.reveal, markSolved: async () => {}, check: async () => ({}) },
}));
vi.mock("./usePuzzleQuery", () => ({
  usePuzzleQuery: ({ theme = "" }: { theme?: string }) => {
    const page = mocks.feeds[theme];
    return {
      data: page && { pages: [{ data: page, nextCursor: null }] },
      isPending: !page,
      isError: false,
      isFetching: false,
      hasNextPage: false,
      fetchNextPage: () => {},
      refetch: () => {},
    };
  },
}));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const open: Puzzle = { id: "p1", fen: START, moves: ["e2e4", "e7e5", "g1f3"], rating: 900, themes: [] };
const hidden: Puzzle = { id: "p2", fen: START, moves: [], rating: 1500, themes: [], hidden: true };

const start = (props: { theme?: string; rated?: boolean }) => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return mountHook(useBasePuzzleSession, props, wrapper);
};
/** The player moves a piece on the board (the board tells its move handler) */
const playOnBoard = (from: string, to: string) =>
  act(async () => mocks.cg.set.mock.calls.filter(([config]) => config.events?.move).at(-1)![0].events.move(from, to));
/** Who may move pieces now, as the board was last told */
const movableColor = () => mocks.cg.set.mock.calls.filter(([config]) => config.movable).at(-1)![0].movable.color;

beforeEach(() => {
  vi.useFakeTimers();
  for (const mock of [mocks.cg.set, mocks.cg.move, mocks.cg.setAutoShapes, mocks.reveal, mocks.toastError]) mock.mockReset();
  mocks.chessRef.current = new Chess();
  mocks.feeds = {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("changing the puzzle theme", () => {
  it("drops the opponent's reply that was still to be played on the puzzle left behind", async () => {
    mocks.feeds[""] = [open];
    const session = await start({ theme: "" });
    expect(session.current.puzzle?.id).toBe("p1");
    await playOnBoard("e2", "e4");

    // The new theme's puzzles haven't arrived yet
    await session.rerender({ theme: "fork" });
    expect(session.current.puzzle).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_000)));

    expect(mocks.cg.move).not.toHaveBeenCalled();
    expect(movableColor()).toBeUndefined();
    await session.unmount();
  });

  it("still plays the reply when the theme stays", async () => {
    mocks.feeds[""] = [open];
    const session = await start({ theme: "" });
    await playOnBoard("e2", "e4");
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_000)));
    expect(mocks.cg.move).toHaveBeenCalledWith("e7", "e5");
    expect(movableColor()).toBe("white");
    await session.unmount();
  });
});

describe("asking for a hint on a rated puzzle", () => {
  it("asks the server for the solution once, however often the button is pressed meanwhile", async () => {
    let answer!: (result: PuzzleCheckResult) => void;
    mocks.reveal.mockReturnValue(new Promise<PuzzleCheckResult>((resolve) => (answer = resolve)));
    mocks.feeds[""] = [hidden];
    const session = await start({ rated: true });
    expect(session.current.puzzle?.hidden).toBe(true);

    await act(async () => {
      session.current.onHint();
      session.current.onHint();
    });
    await act(async () => session.current.onHint());
    expect(mocks.reveal).toHaveBeenCalledTimes(1);

    await act(async () =>
      answer({
        result: "failed",
        line: ["e2e4", "e7e5"],
        attempt: { rated: true, puzzleRating: 1490, highestPuzzleRating: 1500, ratingChange: -10 },
      })
    );
    expect(session.current.puzzle).toMatchObject({ hidden: false, moves: ["e2e4", "e7e5"] });
    expect(mocks.cg.set.mock.calls.filter(([config]) => config.drawable).at(-1)![0].drawable.shapes).toEqual([
      { orig: "e2", dest: "e4", brush: "green" },
    ]);
    expect(mocks.toastError).not.toHaveBeenCalled();

    // The solution is known now: another hint needs no request
    await act(async () => session.current.onHint());
    expect(mocks.reveal).toHaveBeenCalledTimes(1);
    await session.unmount();
  });

  it("can be asked again after a request that failed", async () => {
    mocks.reveal.mockRejectedValueOnce(new Error("Network Error"));
    mocks.feeds[""] = [hidden];
    const session = await start({ rated: true });
    await act(async () => session.current.onHint());
    expect(mocks.toastError).toHaveBeenCalledTimes(1);

    mocks.reveal.mockReturnValue(new Promise(() => {}));
    await act(async () => session.current.onHint());
    expect(mocks.reveal).toHaveBeenCalledTimes(2);
    await session.unmount();
  });
});
