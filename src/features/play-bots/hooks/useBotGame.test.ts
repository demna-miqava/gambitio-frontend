import { act } from "react";
import type { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import type { Bot } from "../constants/bots";
import { useBotGame } from "./useBotGame";

// The engine is a stand-in a test answers by hand: when its set-up is done,
// and each search's move
const engine = vi.hoisted(() => ({
  setUpDone: () => {},
  searches: [] as { fen: string; answer: (uci: string) => void }[],
}));
const mocks = vi.hoisted(() => ({
  cg: { set: vi.fn(), playPremove: vi.fn(), stop: vi.fn(), cancelPremove: vi.fn(), selectSquare: vi.fn() },
  picker: null as null | {
    chessRef: { current: Chess };
    playMove: (from: string, to: string, promotion?: string) => unknown;
  },
}));

vi.mock("../services/botEngine", () => ({
  BotEngine: class {
    newGame() {
      return new Promise<void>((resolve) => {
        engine.setUpDone = resolve;
      });
    }
    bestMove(fen: string) {
      return new Promise<string>((resolve) => {
        engine.searches.push({ fen, answer: resolve });
      });
    }
    stop() {}
    destroy() {}
  },
}));
vi.mock("@/features/game/hooks/useChessground", () => ({
  useChessground: () => ({ boardRef: { current: null }, cgRef: { current: mocks.cg } }),
}));
vi.mock("@/features/game/hooks/useBoardSettings", () => ({ useBoardSettings: () => ({ autoQueen: true }) }));
vi.mock("@/features/game/hooks/useBoardOrientation", () => ({
  useBoardOrientation: (_cgRef: unknown, color: string) => ({ orientation: color, flip: () => {} }),
}));
vi.mock("@/features/game/hooks/usePromotionPicker", () => ({
  usePromotionPicker: (
    _cgRef: unknown,
    chessRef: { current: Chess },
    playMove: (from: string, to: string, promotion?: string) => unknown
  ) => {
    mocks.picker = { chessRef, playMove };
    return { pendingPromotion: null, setPendingPromotion: () => {}, selectPromotion: () => {} };
  },
}));
vi.mock("@/features/game/hooks/useMoveNavigation", () => ({
  useMoveNavigation: () => ({ viewingIndex: null, goToLastMove: () => {} }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({
  useChessSound: () => ({ playSoundForMove: () => {}, playGameEndSound: () => {} }),
}));

const BOT: Bot = { id: "club-bot", name: "Club Player Clara", rating: 1200, description: "" };

const start = (color: "white" | "black") => mountHook(() => useBotGame(BOT, color), undefined);
/** Lets the promises and the bot's thinking time that were waiting go by */
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(1_000)));

beforeEach(() => {
  vi.useFakeTimers();
  engine.searches = [];
  mocks.picker = null;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a bot game's first moves, while the engine is still being set up", () => {
  it("searches once for the reply to a move the player made before the set-up was done", async () => {
    const game = await start("white");
    await act(async () => void mocks.picker!.playMove("e2", "e4"));
    await settle();
    expect(engine.searches).toHaveLength(1);

    await act(async () => engine.setUpDone());
    await act(async () => engine.searches[0]!.answer("e7e5"));
    await settle();

    // Not a second search of the same position, with the first one's move dropped
    expect(engine.searches).toHaveLength(1);
    expect(game.current.history.map((move) => move.san)).toEqual(["e4", "e5"]);
    expect(game.current.thinking).toBe(false);
    await game.unmount();
  });

  it("has the bot move first, once set up, when the player has Black", async () => {
    const game = await start("black");
    expect(engine.searches).toHaveLength(0);
    await act(async () => engine.setUpDone());
    await settle();
    expect(engine.searches).toHaveLength(1);
    await act(async () => engine.searches[0]!.answer("d2d4"));
    await settle();
    expect(game.current.history.map((move) => move.san)).toEqual(["d4"]);
    await game.unmount();
  });
});
