import { act, createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { mountTree } from "@/features/puzzles/testing/mountHook";
import { EngineAnalysisProvider, useAnalysis, type EngineAnalysisState } from "../contexts/EngineAnalysisContext";
import type { EvaluationLine } from "../types";
import { EvaluationBar } from "./EvaluationBar";

// The line the bar shows is read from what it asks the bar's share for
const shownLine = vi.hoisted(() => vi.fn());
vi.mock("../utils/engineAnalysis.utils", async (original) => ({
  ...(await original<typeof import("../utils/engineAnalysis.utils")>()),
  getWhitePercentage: (line: EvaluationLine) => {
    shownLine(line);
    return 50;
  },
}));

const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const AFTER_E4_E5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
const line = (depth: number, score: number): EvaluationLine => ({ depth, multipv: 1, score, pv: ["e7e5"] });

afterEach(() => {
  vi.unstubAllGlobals();
});

it("shows a position's own rough value instead of keeping another position's, and holds it against shallower ones", async () => {
  let analysed!: (analysis: Partial<EngineAnalysisState>) => Promise<void>;
  const Engine = () => {
    const { setAnalysis } = useAnalysis();
    analysed = (analysis) => act(async () => setAnalysis(analysis));
    return null;
  };
  const bar = await mountTree(
    createElement(EngineAnalysisProvider, null, createElement(Engine), createElement(EvaluationBar))
  );
  const shown = () => shownLine.mock.calls.at(-1)?.[0];

  await analysed({ lines: [line(18, 150)], fen: AFTER_E4 });
  expect(shown()).toMatchObject({ score: 150 });

  // A search cut short (the engine was paused) on the next position
  await analysed({ lines: [line(6, -300)], fen: AFTER_E4_E5 });
  expect(shown()).toMatchObject({ score: -300 });

  await analysed({ lines: [line(3, 500)], fen: AFTER_E4_E5 });
  expect(shown()).toMatchObject({ score: -300 });

  await analysed({ lines: [line(12, -40)], fen: AFTER_E4_E5 });
  expect(shown()).toMatchObject({ score: -40 });
  await bar.unmount();
});
