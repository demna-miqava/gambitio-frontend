import { act, createElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "../testing/mountHook";
import type { Puzzle } from "../types/puzzle.types";
import { useBasePuzzleSession } from "./useBasePuzzleSession";
import { usePuzzleExploration } from "./usePuzzleExploration";

type MoveHandler = (orig: string, dest: string) => void;
interface BoardConfig {
  fen?: string;
  movable?: { color?: string };
  events?: { move?: MoveHandler };
}

// The board stands in for Chessground where it matters here: a move made
// through its API reaches the move handler set at that moment, a tick later
const mocks = vi.hoisted(() => {
  const cg = {
    handler: undefined as MoveHandler | undefined,
    configs: [] as BoardConfig[],
    moves: [] as string[],
    set(config: BoardConfig) {
      cg.configs.push(config);
      if (config.events && "move" in config.events) cg.handler = config.events.move;
    },
    move(orig: string, dest: string) {
      cg.moves.push(orig + dest);
      const handler = cg.handler;
      if (handler) setTimeout(() => handler(orig, dest), 1);
    },
    setAutoShapes() {},
  };
  return { cg, chessRef: { current: null as unknown }, feed: [] as unknown[] };
});

vi.mock("@clerk/clerk-react", () => ({ useAuth: () => ({ userId: "user_1" }) }));
vi.mock("sonner", () => ({ toast: { error: () => {}, info: () => {} } }));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({
    chessRef: mocks.chessRef,
    cgRef: { current: mocks.cg },
    inputLockedRef: { current: false },
    setOrientation: () => {},
  }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({
  useChessSound: () => ({ playSound: () => {}, playSoundForMove: () => {} }),
}));
vi.mock("../services/puzzle.service", () => ({
  puzzleService: { reveal: async () => ({}), markSolved: async () => {}, check: async () => ({}) },
}));
vi.mock("./usePuzzleQuery", () => ({
  usePuzzleQuery: () => ({
    data: { pages: [{ data: mocks.feed, nextCursor: null }] },
    isPending: false,
    isError: false,
    isFetching: false,
    hasNextPage: false,
    fetchNextPage: () => {},
    refetch: () => {},
  }),
}));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const puzzle: Puzzle = { id: "p1", fen: START, moves: ["e2e4", "e7e5", "g1f3"], rating: 900, themes: [] };

/** The puzzle page's two halves: the session, and the exploring its controls offer */
const usePage = () => {
  const session = useBasePuzzleSession({});
  const exploration = usePuzzleExploration(session.status, session.puzzle?.id);
  return { session, exploration };
};
const start = () => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return mountHook(usePage, undefined, wrapper);
};
const dragOnBoard = (orig: string, dest: string) => act(async () => mocks.cg.handler!(orig, dest));
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  mocks.cg.handler = undefined;
  mocks.cg.configs = [];
  mocks.cg.moves = [];
  mocks.chessRef.current = new Chess();
  mocks.feed = [puzzle];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("asking for the solution while exploring a missed puzzle", () => {
  it("plays the solution from the puzzle's start, on a board nobody can move on", async () => {
    const page = await start();
    await dragOnBoard("d2", "d4");
    expect(page.current.session.status).toBe("failed");
    await act(async () => page.current.exploration.start());
    await dragOnBoard("e7", "e5");
    const explored = page.current.exploration.fen;
    expect(explored).toContain("4p3/3P4");

    // A click: React renders its state changes, effects included, before any timer
    const before = mocks.cg.configs.length;
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    flushSync(() => page.current.session.onShowSolution());
    vi.advanceTimersByTime(1);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await pass(2_000);

    expect(mocks.cg.moves).toEqual(["e2e4", "e7e5", "g1f3"]);
    expect(page.current.session.status).toBe("success");
    expect(page.current.exploration.active).toBe(false);
    const since = mocks.cg.configs.slice(before);
    expect(since.filter((config) => config.fen).map((config) => config.fen)).toEqual([START]);
    expect(since.filter((config) => config.movable?.color)).toEqual([]);
    await page.unmount();
  });
});
