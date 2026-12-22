import { act, createElement, type ReactNode } from "react";
import { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import { ArchiveGameProvider, useArchiveGame } from "./ArchiveGameContext";

type MoveHandler = (orig: string, dest: string) => void;
const mocks = vi.hoisted(() => {
  const board = {
    onMove: undefined as MoveHandler | undefined,
    set(config: { events?: { move?: MoveHandler } }) {
      if (config.events?.move) board.onMove = config.events.move;
    },
  };
  return { board, chessRef: { current: null as unknown } };
});

vi.mock("sonner", () => ({ toast: Object.assign(() => {}, { success: () => {}, error: () => {} }) }));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({ chessRef: mocks.chessRef, cgRef: { current: mocks.board }, setTurn: () => {} }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({ useChessSound: () => ({ playSound: () => {} }) }));
vi.mock("@/features/game/hooks/useArrowKeyNavigation", () => ({ useArrowKeyNavigation: () => {} }));
vi.mock("@/features/settings/SettingsContext", () => ({
  useSettings: () => ({ settings: { autoPromoteToQueenEnabled: false } }),
}));

// White's a-pawn is one step from promoting
const PGN = '[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/8/K7 w - - 0 1"]\n\n1. Kb1 Kg7 *';

const open = () =>
  mountHook(useArchiveGame, undefined, ({ children }: { children: ReactNode }) =>
    createElement(ArchiveGameProvider, { pgn: PGN, children })
  );
const dragOnBoard = (orig: string, dest: string) => act(async () => mocks.board.onMove!(orig, dest));

beforeEach(() => {
  mocks.board.onMove = undefined;
  mocks.chessRef.current = new Chess();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a promotion waiting for its piece on an analysis board", () => {
  it("is dropped when another move is stepped to", async () => {
    const game = await open();
    await act(async () => game.current.goToEnd());
    await dragOnBoard("a7", "a8");
    expect(game.current.pendingPromotion).toMatchObject({ from: "a7", to: "a8", color: "white" });

    await act(async () => game.current.goBack());
    expect(game.current.pendingPromotion).toBeNull();
    // Picking a piece now adds nothing to the move it would have been played from
    expect(game.current.currentNode.children).toHaveLength(1);
    await game.unmount();
  });

  it("is played when its piece is picked", async () => {
    const game = await open();
    await act(async () => game.current.goToEnd());
    await dragOnBoard("a7", "a8");
    await act(async () => game.current.handlePromotionSelect("n"));
    expect(game.current.pendingPromotion).toBeNull();
    expect(game.current.currentNode.move?.san).toBe("a8=N");
    await game.unmount();
  });

  it("playUciAt branches a variation from a parent position and steps into it", async () => {
    const game = await open();
    // Step to 1. Kb1 (path length 1)
    await act(async () => game.current.goForward());
    expect(game.current.currentNode.move?.san).toBe("Kb1");
    const parentPath = game.current.path.slice(0, -1);

    // Play 1. a8=Q from the parent (start) position instead of 1. Kb1
    await act(async () => game.current.playUciAt(parentPath, "a7a8q"));
    expect(game.current.currentNode.move?.san).toBe("a8=Q");
    expect(game.current.isInVariation).toBe(true);
    expect(game.current.root.children.map((c) => c.move?.san)).toEqual(["Kb1", "a8=Q"]);
    await game.unmount();
  });

  it("playUciAt normalizes uppercase promotion UCI and ignores invalid paths or illegal UCI moves", async () => {
    const game = await open();
    await act(async () => game.current.goForward());
    expect(game.current.currentNode.move?.san).toBe("Kb1");
    const pathAtKb1 = game.current.path;

    // Broken path must not fall back to root or corrupt `path`
    await act(async () => game.current.playUciAt(["missing-node"], "a7a8q"));
    expect(game.current.path).toEqual(pathAtKb1);
    expect(game.current.currentNode.move?.san).toBe("Kb1");
    expect(game.current.root.children.map((c) => c.move?.san)).toEqual(["Kb1"]);

    // Illegal or malformed UCI at a valid path leaves position untouched
    await act(async () => game.current.playUciAt([], "e2e4"));
    await act(async () => game.current.playUciAt([], "(none)"));
    expect(game.current.path).toEqual(pathAtKb1);

    // Uppercase promotion piece is accepted
    await act(async () => game.current.playUciAt([], "A7A8N"));
    expect(game.current.currentNode.move?.san).toBe("a8=N");
    await game.unmount();
  });
});
