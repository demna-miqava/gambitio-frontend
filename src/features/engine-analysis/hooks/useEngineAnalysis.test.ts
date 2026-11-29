import { act, createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import { EngineAnalysisProvider, useAnalysis } from "../contexts/EngineAnalysisContext";
import type { MultiPvResult } from "../services/stockfish";
import { useEngineAnalysis } from "./useEngineAnalysis";

// The engine is a stand-in: a test ends each search itself
const engine = vi.hoisted(() => {
  const searches: { fen: string; end: (result: unknown) => void }[] = [];
  return {
    searches,
    stop: vi.fn(),
    analyzeMultiPv: (fen: string) =>
      new Promise((resolve) => {
        searches.push({ fen, end: resolve });
      }),
  };
});

vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({ chessRef: { current: null } }),
}));
vi.mock("@/features/engine-analysis/hooks/useStockfish", () => ({
  useStockfish: () => ({
    isReady: true,
    isThinking: false,
    stop: engine.stop,
    analyzeMultiPv: engine.analyzeMultiPv,
  }),
}));

const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const AFTER_E4_E5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
/** What a search cut short has to report */
const shallow: MultiPvResult = { depth: 6, lines: [{ depth: 6, multipv: 1, score: 30, pv: ["e7e5"] }] };

const useLiveAnalysis = (props: { fen: string; paused: boolean }) => {
  useEngineAnalysis(props);
  return useAnalysis().analysis;
};
const start = (props: { fen: string; paused: boolean }) =>
  mountHook(useLiveAnalysis, props, ({ children }: { children: ReactNode }) =>
    createElement(EngineAnalysisProvider, null, children)
  );
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  engine.searches.length = 0;
  engine.stop.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("pausing the live engine (a game review starts)", () => {
  it("keeps what the search under way had found for the position", async () => {
    const analysis = await start({ fen: AFTER_E4, paused: false });
    await pass(300);
    expect(engine.searches.map((search) => search.fen)).toEqual([AFTER_E4]);

    await analysis.rerender({ fen: AFTER_E4, paused: true });
    expect(engine.stop).toHaveBeenCalled();
    await act(async () => engine.searches[0]!.end(shallow));

    expect(analysis.current).toMatchObject({ fen: AFTER_E4, depth: 6, isAnalyzing: false });
    expect(analysis.current.lines).toEqual(shallow.lines);
    await analysis.unmount();
  });

  it("never starts a search that was still waiting to", async () => {
    const analysis = await start({ fen: AFTER_E4, paused: false });
    await pass(100);
    await analysis.rerender({ fen: AFTER_E4, paused: true });
    await pass(1_000);
    expect(engine.searches).toEqual([]);
    expect(analysis.current.isAnalyzing).toBe(false);

    // And resumes on the board's position afterwards
    await analysis.rerender({ fen: AFTER_E4_E5, paused: false });
    await pass(300);
    expect(engine.searches.map((search) => search.fen)).toEqual([AFTER_E4_E5]);
    await analysis.unmount();
  });
});
