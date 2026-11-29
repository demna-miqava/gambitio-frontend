import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import { useDrillScan } from "./useDrillScan";

const mocks = vi.hoisted(() => ({
  getScanCandidates: vi.fn(),
  recordDrillScan: vi.fn(),
  evaluate: vi.fn(),
}));
vi.mock("@/services/conversionDrills", () => ({
  getScanCandidates: mocks.getScanCandidates,
  recordDrillScan: mocks.recordDrillScan,
}));
// No Stockfish: every position is level
vi.mock("@/features/game-review/services/reviewEngine", () => ({
  ReviewEngine: class {
    evaluate = mocks.evaluate;
    terminate() {}
  },
}));

/** Black never got to move: nothing for the engine to look at */
const ONE_MOVE = { gameId: 11, pgn: "1. e4", color: "black" };
const TWO_MOVES = { gameId: 12, pgn: "1. e4 e5 2. Nf3 Nc6", color: "black" };

const start = () => {
  const queryClient = new QueryClient();
  return mountHook(useDrillScan, undefined, ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children)
  );
};

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.evaluate.mockResolvedValue({ type: "cp", value: 0 });
  mocks.recordDrillScan.mockResolvedValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a scan for drills", () => {
  it("reports each game it looked at", async () => {
    mocks.getScanCandidates.mockResolvedValue([ONE_MOVE, TWO_MOVES]);
    const scan = await start();
    await act(async () => scan.current.start());
    expect(mocks.recordDrillScan.mock.calls).toEqual([
      [11, null],
      [12, null],
    ]);
    expect(scan.current.state).toEqual({ status: "done", scanned: 2, found: 0 });
    await scan.unmount();
  });

  it("reports nothing once it has been stopped, even for a game that needed no engine", async () => {
    let arrive!: (games: unknown[]) => void;
    mocks.getScanCandidates.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const scan = await start();
    await act(async () => void scan.current.start());
    await act(async () => scan.current.cancel());
    await act(async () => arrive([ONE_MOVE, TWO_MOVES]));

    expect(mocks.recordDrillScan).not.toHaveBeenCalled();
    expect(scan.current.state).toEqual({ status: "done", scanned: 0, found: 0 });
    await scan.unmount();
  });
});
