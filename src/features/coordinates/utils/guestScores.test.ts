import { describe, expect, it } from "vitest";
import { parseGuestScores, withGuestRun } from "./guestScores";
import type { CoordinateRunResult, CoordinateScores } from "../types";

const run = (change: Partial<CoordinateRunResult> = {}): CoordinateRunResult => ({
  mode: "find",
  seconds: 30,
  perspective: "white",
  withPieces: true,
  score: 12,
  misses: 2,
  ...change,
});
const EMPTY: CoordinateScores = { bests: [], recent: [] };
const AT = new Date("2026-12-08T10:00:00.000Z");

describe("withGuestRun", () => {
  it("answers a first run as the server does: a best, and none before it", () => {
    const { scores, recorded } = withGuestRun(EMPTY, run(), AT, "a");
    expect(recorded.previousBest).toBeNull();
    expect(recorded.best).toMatchObject({ seconds: 30, perspective: "white", best: 12 });
    expect(recorded.run).toMatchObject({ id: "a", score: 12, misses: 2, createdAt: AT.toISOString() });
    expect(scores.bests).toEqual([recorded.best]);
    expect(scores.recent).toEqual([recorded.run]);
  });

  it("keeps the best when a run doesn't beat it, and lists the run first", () => {
    const first = withGuestRun(EMPTY, run({ score: 12 }), AT, "a").scores;
    const { scores, recorded } = withGuestRun(first, run({ score: 9 }), AT, "b");
    expect(recorded.previousBest).toBe(12);
    expect(recorded.best.best).toBe(12);
    expect(scores.bests).toHaveLength(1);
    expect(scores.recent.map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("raises the best when a run beats it", () => {
    const first = withGuestRun(EMPTY, run({ score: 12 }), AT, "a").scores;
    const { scores, recorded } = withGuestRun(first, run({ score: 15 }), AT, "b");
    expect(recorded.previousBest).toBe(12);
    expect(scores.bests).toEqual([expect.objectContaining({ best: 15 })]);
  });

  it("keeps a best per run length and side", () => {
    let scores = withGuestRun(EMPTY, run({ score: 12 }), AT, "a").scores;
    scores = withGuestRun(scores, run({ score: 20, seconds: 60 }), AT, "b").scores;
    const black = withGuestRun(scores, run({ score: 5, perspective: "black" }), AT, "c");
    expect(black.recorded.previousBest).toBeNull();
    expect(black.scores.bests).toHaveLength(3);
  });

  it("doesn't grow for ever", () => {
    let scores = EMPTY;
    for (let i = 0; i < 80; i++) scores = withGuestRun(scores, run({ score: i }), AT, String(i)).scores;
    expect(scores.recent).toHaveLength(48);
    expect(scores.recent[0]?.id).toBe("79");
  });
});

describe("parseGuestScores", () => {
  it("reads back what was stored", () => {
    const { scores } = withGuestRun(EMPTY, run(), AT, "a");
    expect(parseGuestScores(JSON.stringify(scores))).toEqual(scores);
  });

  it("is empty for nothing, or for something that isn't scores", () => {
    expect(parseGuestScores(null)).toEqual(EMPTY);
    expect(parseGuestScores("not json")).toEqual(EMPTY);
    expect(parseGuestScores("null")).toEqual(EMPTY);
    expect(parseGuestScores('{"bests":7,"recent":"x"}')).toEqual(EMPTY);
  });

  it("drops entries that aren't scores, keeping the ones that are", () => {
    const { scores } = withGuestRun(EMPTY, run(), AT, "a");
    const stored = JSON.stringify({
      bests: [...scores.bests, { mode: "find", seconds: 45, perspective: "white", best: 99, achievedAt: "x" }, null],
      recent: [...scores.recent, { id: 3, score: "many" }],
    });
    expect(parseGuestScores(stored)).toEqual(scores);
  });
});
