import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QKEY_DUEL } from "@/constants/queryKeys";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import type { DuelMoveResult, DuelState, FinishedPuzzle, ShownPuzzle } from "../types";
import { useDuelGame } from "./useDuelGame";

// The hook mounted for real (its effects run and its state moves on), with
// the board, the sounds, the toasts and the server stood in for
const mocks = vi.hoisted(() => ({
  cg: { set: vi.fn(), state: { dom: { bounds: { clear: vi.fn() } } } },
  picker: null as null | {
    chessRef: { current: Chess };
    playMove: (from: string, to: string, promotion?: string) => void;
  },
  getDuel: vi.fn(),
  sendDuelMove: vi.fn(),
  toastError: vi.fn(),
  playSoundForMove: vi.fn(),
}));

vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));
vi.mock("@/hooks/useMessageDispatcher", () => ({ useMessageDispatcher: () => {} }));
vi.mock("@/services/websocketMessageDispatcher", () => ({ notificationMessages: {} }));
vi.mock("@/features/game/hooks/useChessground", () => ({
  useChessground: () => ({ boardRef: { current: null }, cgRef: { current: mocks.cg } }),
}));
vi.mock("@/features/game/hooks/useBoardSettings", () => ({ useBoardSettings: () => ({ autoQueen: false }) }));
vi.mock("@/features/game/hooks/usePromotionPicker", () => ({
  usePromotionPicker: (
    _cgRef: unknown,
    chessRef: { current: Chess },
    playMove: (from: string, to: string, promotion?: string) => void
  ) => {
    mocks.picker = { chessRef, playMove };
    return { pendingPromotion: null, setPendingPromotion: () => {}, selectPromotion: () => {} };
  },
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({
  useChessSound: () => ({ playSoundForMove: mocks.playSoundForMove, playGameEndSound: () => {} }),
}));
vi.mock("@/services/puzzleDuels", () => ({ getDuel: mocks.getDuel, sendDuelMove: mocks.sendDuelMove }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

const DUEL_ID = 7;
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const NOW = new Date("2026-11-21T12:00:00Z").getTime();

const puzzle = (over: Partial<ShownPuzzle> = {}): ShownPuzzle => ({ index: 3, fen: START, played: [], rating: 900, ...over });
const finishedPuzzle = (index: number): FinishedPuzzle => ({
  index,
  puzzleId: `p${index}`,
  fen: START,
  solution: ["g1f3"],
  rating: 900,
  themes: [],
});

/** A duel half a minute in, the viewer (player 1) on its fourth puzzle */
const duel = (over: Partial<DuelState> = {}): DuelState => ({
  id: DUEL_ID,
  status: "active",
  serverNow: NOW,
  startsAt: NOW - 30_000,
  endsAt: NOW + 150_000,
  endedAt: null,
  endReason: null,
  winnerId: null,
  rematchOf: null,
  maxStrikes: 3,
  players: [
    { userId: 2, username: "rook_lift", avatarUrl: null, score: 1, strikes: 0, out: false },
    {
      userId: 1,
      username: "queenside",
      avatarUrl: null,
      score: 2,
      strikes: 1,
      out: false,
      results: [
        { index: 0, solved: true },
        { index: 1, solved: false },
        { index: 2, solved: true },
      ],
    },
  ],
  puzzle: puzzle(),
  finishedPuzzles: [],
  ...over,
});

const moveResult = (over: Partial<DuelMoveResult> = {}): DuelMoveResult => ({
  outcome: "continue",
  move: "e2e4",
  reply: "e7e5",
  finishedPuzzle: null,
  nextPuzzle: null,
  score: 2,
  strikes: 1,
  out: false,
  ...over,
});

const open = async (state: DuelState) => {
  const queryClient = new QueryClient();
  queryClient.setQueryData([QKEY_DUEL, DUEL_ID], state);
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const game = await mountHook(() => useDuelGame(DUEL_ID), undefined, wrapper);
  return { game, queryClient };
};
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const play = (from: string, to: string) => act(async () => mocks.picker!.playMove(from, to));
/** The move marked on the board now: the last one any update named */
const markedMove = () => mocks.cg.set.mock.calls.filter(([config]) => "lastMove" in config).at(-1)?.[0].lastMove;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  for (const mock of [mocks.getDuel, mocks.sendDuelMove, mocks.toastError, mocks.playSoundForMove, mocks.cg.set]) {
    mock.mockReset();
  }
  mocks.picker = null;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("after the duel's clock has run out", () => {
  // Mid-puzzle when the clock ran out
  const timeUp = () => duel({ endsAt: NOW - 500 });

  it("keeps asking the server until it says the duel is over", async () => {
    // The first answer comes before the server has ended the duel, the second fails
    mocks.getDuel
      .mockResolvedValueOnce({ ...timeUp(), serverNow: NOW + 2_500 })
      .mockRejectedValueOnce(new Error("Network Error"))
      .mockRejectedValueOnce(new Error("Network Error"))
      .mockResolvedValue(duel({ status: "finished", winnerId: 1, endReason: "time", endedAt: NOW, puzzle: null }));
    const { game } = await open(timeUp());
    expect(game.current.phase).toBe("waiting");

    await pass(2_500);
    expect(mocks.getDuel).toHaveBeenCalledTimes(1);
    expect(game.current.phase).toBe("waiting");

    await pass(10_000);
    expect(game.current.phase).toBe("over");
    const asked = mocks.getDuel.mock.calls.length;

    // Nothing more once it's over
    await pass(10_000);
    expect(mocks.getDuel).toHaveBeenCalledTimes(asked);
    await game.unmount();
  });

  it("waits for a slow answer instead of asking again over it", async () => {
    mocks.getDuel.mockReturnValue(new Promise(() => {}));
    const { game } = await open(timeUp());
    await pass(10_000);
    expect(mocks.getDuel).toHaveBeenCalledTimes(1);
    await game.unmount();
  });
});

describe("the move marked on the duel's board", () => {
  it("is the player's own while the server judges it, then the reply", async () => {
    mocks.sendDuelMove.mockResolvedValue(moveResult());
    const { game } = await open(duel());
    expect(markedMove()).toBeUndefined();

    mocks.sendDuelMove.mockReturnValueOnce(new Promise(() => {}));
    await play("e2", "e4");
    expect(markedMove()).toEqual(["e2", "e4"]);
    await game.unmount();
  });

  it("is the opponent's reply once it has been played, with the board open again", async () => {
    mocks.sendDuelMove.mockResolvedValue(moveResult());
    const { game } = await open(duel());
    await play("e2", "e4");
    await pass(300);
    expect(game.current.puzzle?.played).toEqual(["e2e4", "e7e5"]);
    expect(markedMove()).toEqual(["e7", "e5"]);
    expect(mocks.cg.set.mock.calls.at(-1)![0].movable.color).toBe("white");
    await game.unmount();
  });

  it("goes back to the one before when the move never reached the server", async () => {
    let fail!: (error: Error) => void;
    mocks.sendDuelMove.mockReturnValue(new Promise<DuelMoveResult>((_resolve, reject) => (fail = reject)));
    mocks.getDuel.mockReturnValue(new Promise(() => {}));
    const { game } = await open(duel({ puzzle: puzzle({ played: ["e2e4", "e7e5"] }) }));
    expect(markedMove()).toEqual(["e7", "e5"]);
    await play("g1", "f3");
    expect(markedMove()).toEqual(["g1", "f3"]);
    await act(async () => fail(new Error("Network Error")));
    expect(markedMove()).toEqual(["e7", "e5"]);
    expect(mocks.cg.set.mock.calls.at(-1)![0].fen).toBe(mocks.picker!.chessRef.current.fen());
    await game.unmount();
  });
});

describe("the results of the player's puzzles", () => {
  it("count a puzzle once when the server's state brought its result before the move's answer did", async () => {
    let answer!: (result: DuelMoveResult) => void;
    mocks.sendDuelMove.mockReturnValue(new Promise<DuelMoveResult>((resolve) => (answer = resolve)));
    const { game, queryClient } = await open(duel());
    await play("g1", "f3");

    // The duel is read again (it ended, say) while the move's answer is on its way
    const later = duel({ puzzle: puzzle({ index: 4 }), finishedPuzzles: [finishedPuzzle(3)] });
    later.players[1] = { ...later.players[1]!, score: 3, results: [...later.players[1]!.results!, { index: 3, solved: true }] };
    queryClient.setQueryData([QKEY_DUEL, DUEL_ID], later);
    await pass(0);
    expect(game.current.me?.results).toHaveLength(4);

    await act(async () =>
      answer(moveResult({ outcome: "solved", move: "g1f3", reply: undefined, score: 3, finishedPuzzle: finishedPuzzle(3), nextPuzzle: puzzle({ index: 4 }) }))
    );
    expect(game.current.me?.results?.map((r) => r.index)).toEqual([0, 1, 2, 3]);
    await game.unmount();
  });
});

describe("leaving the duel's page while a move is on its way", () => {
  it("plays no reply, sound or request once its answer comes", async () => {
    let answer!: (result: DuelMoveResult) => void;
    mocks.sendDuelMove.mockReturnValue(new Promise<DuelMoveResult>((resolve) => (answer = resolve)));
    const { game } = await open(duel());
    await play("e2", "e4");
    await game.unmount();

    answer(moveResult({ outcome: "wrong", reply: undefined, strikes: 3, out: true }));
    await vi.advanceTimersByTimeAsync(5_000);
    // Only the player's own move sounded, before they left
    expect(mocks.playSoundForMove).toHaveBeenCalledTimes(1);
    expect(mocks.getDuel).not.toHaveBeenCalled();
  });

  it("says nothing when the move then fails", async () => {
    let fail!: (error: Error) => void;
    mocks.sendDuelMove.mockReturnValue(new Promise<DuelMoveResult>((_resolve, reject) => (fail = reject)));
    const { game } = await open(duel());
    await play("e2", "e4");
    await game.unmount();

    fail(new Error("Network Error"));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(mocks.toastError).not.toHaveBeenCalled();
    expect(mocks.getDuel).not.toHaveBeenCalled();
  });
});
