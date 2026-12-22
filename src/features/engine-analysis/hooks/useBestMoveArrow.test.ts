import { act, createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import { EngineAnalysisProvider, useAnalysis } from "../contexts/EngineAnalysisContext";
import { useBestMoveArrow } from "./useBestMoveArrow";

const mocks = vi.hoisted(() => ({
  setAutoShapes: vi.fn(),
}));

vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({
    cgRef: { current: { setAutoShapes: mocks.setAutoShapes } },
  }),
}));

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const OTHER_FEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

const makeStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
};

beforeEach(() => {
  mocks.setAutoShapes.mockReset();
  vi.stubGlobal("localStorage", makeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const useBoardBestMoveArrow = (props: { fen: string; fallbackBestMove?: string }) => {
  useBestMoveArrow(props.fen, props.fallbackBestMove);
  return useAnalysis();
};

const mountWithEngine = (fen: string, defaultEnabled = true, fallbackBestMove?: string) =>
  mountHook(useBoardBestMoveArrow, { fen, fallbackBestMove }, ({ children }: { children: ReactNode }) =>
    createElement(EngineAnalysisProvider, { defaultEnabled, children })
  );

describe("useBestMoveArrow", () => {
  it("draws the engine's top move as a paleBlue arrow when enabled, and hides it when toggled off", async () => {
    const hook = await mountWithEngine(START_FEN);

    await act(async () => {
      hook.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 30, depth: 18, pv: ["g1f3", "d7d5"] }],
      });
    });

    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "g1", dest: "f3", brush: "paleBlue" },
    ]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(false);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(true);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "g1", dest: "f3", brush: "paleBlue" },
    ]);

    await hook.unmount();
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);
  });

  it("remembers the toggle preference in localStorage across mounts", async () => {
    const first = await mountWithEngine(START_FEN);
    await act(async () => {
      first.current.setShowBestMoveArrow(false);
    });
    await first.unmount();

    const second = await mountWithEngine(START_FEN);
    expect(second.current.showBestMoveArrow).toBe(false);

    await act(async () => {
      second.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 25, depth: 15, pv: ["e2e4"] }],
      });
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);
    await second.unmount();
  });

  it("clears the arrow when the engine is off or the analysis is for a different position", async () => {
    const hook = await mountWithEngine(START_FEN);

    await act(async () => {
      hook.current.setAnalysis({
        fen: OTHER_FEN,
        lines: [{ multipv: 1, score: 20, depth: 14, pv: ["e7e5"] }],
      });
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await act(async () => {
      hook.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 20, depth: 14, pv: ["e2e4"] }],
      });
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "e2", dest: "e4", brush: "paleBlue" },
    ]);

    await act(async () => {
      hook.current.setEngineEnabled(false);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await hook.unmount();
  });

  it("falls back to the game review best move when the live engine is off, and still respects the toggle", async () => {
    const hook = await mountWithEngine(START_FEN, false, "d2d4");

    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "d2", dest: "d4", brush: "paleBlue" },
    ]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(false);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(true);
      hook.current.setEngineEnabled(true);
      hook.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 30, depth: 18, pv: ["e2e4"] }],
      });
    });
    // Live engine takes priority over the review fallback
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "e2", dest: "e4", brush: "paleBlue" },
    ]);

    await hook.unmount();
  });
});
