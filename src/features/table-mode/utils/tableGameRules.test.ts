import { describe, expect, it } from "vitest";
import {
  newTableGame,
  tableGameReducer,
  timeLeft,
  type TableAction,
  type TableGameState,
  type TableSetup,
} from "./tableGame";

const setup = (overrides: Partial<TableSetup> = {}): TableSetup => ({
  whiteTime: 60,
  blackTime: 60,
  increment: 0,
  recorderColor: "white",
  recorderName: "annie",
  opponent: { kind: "guest", name: "Bob" },
  clockOnly: false,
  ...overrides,
});
const run = (state: TableGameState, ...actions: TableAction[]) => actions.reduce(tableGameReducer, state);
/** White's clock starts at 1 s on the wall clock */
const started = (overrides: Partial<TableSetup> = {}) =>
  run(newTableGame(setup(overrides), 0, "g1"), { type: "start", now: 1_000 });

describe("a flag that fell before the clock's tick saw it", () => {
  // White has 60 s from 1 s on: by 62 s the flag is down, and no tick has come
  const AFTER_FLAG = 62_000;

  it("decides the game, not a resignation that comes after it", () => {
    const whiteResigns = run(started(), { type: "resign", side: "white", now: AFTER_FLAG });
    expect(whiteResigns.result).toEqual({ result: "black_win", endReason: "timeout" });
    // Black resigning can't turn White's lost game into a win
    const blackResigns = run(started(), { type: "resign", side: "black", now: AFTER_FLAG });
    expect(blackResigns.result).toEqual({ result: "black_win", endReason: "timeout" });
  });

  it("decides the game, not a draw agreed after it", () => {
    const offered = run(started(), { type: "offer_draw", side: "white" });
    const accepted = run(offered, { type: "answer_draw", side: "black", accept: true, now: AFTER_FLAG });
    expect(accepted.result).toEqual({ result: "black_win", endReason: "timeout" });
  });

  it("is the side to move's, whoever resigns", () => {
    // After 1. e4 it is Black's clock that runs, from 2 s on
    const blackToMove = run(started(), { type: "move", san: "e4", now: 2_000 });
    const whiteResigns = run(blackToMove, { type: "resign", side: "white", now: 63_000 });
    expect(whiteResigns.result).toEqual({ result: "white_win", endReason: "timeout" });
    expect(whiteResigns.remaining.black).toBe(0);
  });

  it("leaves resigning and agreeing a draw in time as they were", () => {
    expect(run(started(), { type: "resign", side: "white", now: 30_000 }).result).toEqual({
      result: "black_win",
      endReason: "resignation",
    });
    const drawn = run(
      started(),
      { type: "offer_draw", side: "white" },
      { type: "answer_draw", side: "black", accept: true, now: 30_000 }
    );
    expect(drawn.result).toEqual({ result: "draw", endReason: "draw_agreement" });
  });

  it("can't fall while the game is paused", () => {
    const paused = run(started(), { type: "pause", now: 30_000 });
    expect(run(paused, { type: "resign", side: "black", now: 500_000 }).result).toEqual({
      result: "white_win",
      endReason: "resignation",
    });
  });
});

describe("taking back several moves", () => {
  it("never leaves a clock at zero", () => {
    // 60 s each, 5 s a move. White plays e4 with 10 s left (15 s after the
    // increment), then thinks 12 s over Nf3: 3 s left (8 s after it)
    let state = run(
      started({ increment: 5 }),
      { type: "move", san: "e4", now: 51_000 },
      { type: "move", san: "e5", now: 52_000 },
      { type: "move", san: "Nf3", now: 64_000 },
      { type: "pause", now: 65_000 }
    );
    expect(state.remaining.white).toBe(8_000);

    state = run(state, { type: "takeback" });
    expect(state.remaining.white).toBe(3_000);
    state = run(state, { type: "takeback" }, { type: "takeback" });
    expect(state.moves).toEqual([]);
    expect(state.turn).toBe("white");
    // Less than the increment is left: it can't be taken off a second time
    expect(state.remaining.white).toBe(3_000);

    // Play goes on; White isn't flagged at once
    const resumed = run(state, { type: "resume", now: 70_000 }, { type: "tick", now: 70_100 });
    expect(resumed.status).toBe("running");
    expect(timeLeft(resumed, "white", 70_100)).toBe(2_900);
  });

  it("still takes the increment off when there is more than that left", () => {
    const state = run(
      started({ increment: 5 }),
      { type: "move", san: "e4", now: 11_000 },
      { type: "pause", now: 12_000 },
      { type: "takeback" }
    );
    // 60 s, 10 s spent on the move
    expect(state.remaining.white).toBe(50_000);
  });
});
