import { act, type ReactNode } from "react";
import { Chess } from "chess.js";
import { describe, expect, it, vi } from "vitest";
import { mountHook } from "@/hooks/testing/mountHook";
import { GameNavigationProvider, useGameNavigation } from "./GameNavigationContext";

const board = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("./ChessBoardContext", () => ({
  useChessBoardContext: () => board.current,
}));

type BoardConfig = { fen?: string; movable?: { color?: string; dests?: Map<string, string[]> }; lastMove?: string[] };

/** White's live game after `pgn`, with the page's move navigation */
const setup = (pgn: string) => {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const moves = chess.history({ verbose: true });
  // Chessground as the live board leaves it: White may move
  const cg = { set: vi.fn<(config: BoardConfig) => void>(), cancelPremove: vi.fn() };
  board.current = {
    chessRef: { current: chess },
    cgRef: { current: cg },
    color: "white",
    isArchiveMode: false,
    inputLocked: false,
    moves,
    getMoves: () => moves,
  };
  const page = mountHook(useGameNavigation, undefined, (children: ReactNode) => (
    <GameNavigationProvider>{children}</GameNavigationProvider>
  ));
  /** Who the board lets move: White from the start, then whatever navigation last set */
  const movable = () => {
    const last = cg.set.mock.calls.map(([config]) => config.movable).filter(Boolean).at(-1);
    return last ? last.color : "white";
  };
  return { page, cg, chess, movable };
};

describe("stepping through the moves of a live game", () => {
  it.each(["goToPreviousMove", "goToFirstMove"] as const)(
    "leaves White able to play the first move after %s and back",
    (back) => {
      const { page, movable } = setup("");
      act(() => page.result.current[back]());
      act(() => page.result.current.goToNextMove());
      expect(page.result.current.isViewingHistory).toBe(false);
      expect(movable()).toBe("white");

      act(() => page.result.current[back]());
      act(() => page.result.current.goToLastMove());
      expect(movable()).toBe("white");
      page.unmount();
    }
  );

  it("drops a premove when an earlier position is shown", () => {
    // Black to move: White may have a premove waiting
    const { page, cg } = setup("1. e4 e5 2. Nf3");
    expect(cg.cancelPremove).not.toHaveBeenCalled();
    act(() => page.result.current.goToPreviousMove());
    expect(page.result.current.isViewingHistory).toBe(true);
    expect(cg.cancelPremove).toHaveBeenCalled();
    page.unmount();
  });

  it("shows an earlier position locked, and the live one again with the player's moves", () => {
    const { page, cg, chess, movable } = setup("1. e4 e5");
    act(() => page.result.current.goToPreviousMove());
    expect(movable()).toBeUndefined();
    expect(cg.set.mock.lastCall![0].fen).not.toBe(chess.fen());

    act(() => page.result.current.goToNextMove());
    const live = cg.set.mock.lastCall![0];
    expect(live.fen).toBe(chess.fen());
    expect(live.movable?.color).toBe("white");
    expect(live.movable?.dests?.get("g1")).toEqual(expect.arrayContaining(["f3"]));
    expect(live.lastMove).toEqual(["e7", "e5"]);
    page.unmount();
  });
});
