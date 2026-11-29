import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePuzzle, type PuzzleContextType } from "./PuzzleContext";
import { RushPuzzleProvider } from "./RushPuzzleContext";
import { SurvivalPuzzleProvider } from "./SurvivalPuzzleContext";

const session = vi.hoisted(() => ({ onHint: vi.fn(), onShowSolution: vi.fn() }));
vi.mock("../hooks/useBasePuzzleSession", () => ({
  useBasePuzzleSession: () => ({
    puzzle: { id: "p1", fen: "8/8/8/8/8/8/8/K6k w - - 0 1", moves: ["a1a2"], rating: 900, themes: [] },
    status: "solving",
    isLoading: false,
    sessionStats: { solved: 0, failed: 0, streak: 0 },
    wrongMove: null,
    revealed: false,
    feed: { isPending: false, isError: false, isEmpty: false, retry: () => {} },
    loadNextPuzzle: () => {},
    resetCurrentPuzzle: () => {},
    baseRestart: () => {},
    onRetry: () => {},
    onHint: session.onHint,
    onShowSolution: session.onShowSolution,
  }),
}));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({ cgRef: { current: null }, setInputLocked: () => {} }),
}));
vi.mock("@/hooks/useLocalStorage", () => ({ useLocalStorage: () => [0, () => {}] }));

/** The puzzle context a timed mode's provider gives the page */
const contextOf = (Provider: (props: { children: ReactNode }) => ReactNode) => {
  let context!: PuzzleContextType;
  const Reader = () => {
    context = usePuzzle();
    return null;
  };
  renderToStaticMarkup(
    <Provider>
      <Reader />
    </Provider>
  );
  return context;
};

beforeEach(() => {
  session.onHint.mockReset();
});

describe("hints in the timed modes", () => {
  it.each([
    ["Puzzle Rush", RushPuzzleProvider],
    ["Survival", SurvivalPuzzleProvider],
  ])("%s shows no move of the solution when asked for a hint", (_mode, Provider) => {
    contextOf(Provider).onHint();
    expect(session.onHint).not.toHaveBeenCalled();
  });
});
