import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import { useEndgameAnalysis } from "./useEndgameAnalysis";

// What the hook told the engine, in order; searches never end by themselves
const engine = vi.hoisted(() => ({ log: [] as string[] }));
vi.mock("@/features/engine-analysis/services/stockfish", () => ({
  StockfishService: class {
    init = async () => {};
    analyzeMultiPv = (fen: string) => {
      engine.log.push(`search ${fen}`);
      return new Promise(() => {});
    };
    stop = () => void engine.log.push("stop");
    destroy = () => {};
  },
}));
vi.mock("../services/tablebase", () => ({ fetchTablebase: async () => null, inTablebase: () => false }));

// King and queen against king, and the same after a king move each
const FIRST = "8/8/8/4k3/8/8/3QK3/8 w - - 0 1";
const SECOND = "8/8/5k2/8/8/4K3/3Q4/8 w - - 2 2";

const start = (fen: string) => {
  const queryClient = new QueryClient();
  return mountHook(
    (position: string) => useEndgameAnalysis({ fen: position, enabled: true, paused: false }),
    fen,
    ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: queryClient }, children)
  );
};
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  engine.log = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the engine on an endgame's analysis board", () => {
  it("stops searching a position as soon as the board leaves it", async () => {
    const analysis = await start(FIRST);
    await pass(300);
    expect(engine.log.at(-1)).toBe(`search ${FIRST}`);
    const told = engine.log.length;

    await analysis.rerender(SECOND);
    expect(engine.log.slice(told)).toEqual(["stop"]);
    await pass(300);
    expect(engine.log.slice(told)).toEqual(["stop", `search ${SECOND}`]);
    await analysis.unmount();
  });
});
