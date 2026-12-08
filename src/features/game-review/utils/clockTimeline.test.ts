import { describe, expect, it } from "vitest";
import { parsePgn, parseTimeControlHeader, formatClkTag, parseClkComment } from "@/features/archive-game/utils/pgn";
import { getGameLine } from "./gameLine";
import { buildGameClockTimeline, buildPgnClockTimeline, formatSpentTime } from "./clockTimeline";

describe("clockTimeline", () => {
  it("builds per-ply snapshots and spent times for a standard game", () => {
    // 3+2 game: first 2 plies cost 0; ply 3 (White) spends 5s (+2s inc -> 177s); ply 4 (Black) spends 10s (+2s inc -> 172s)
    const timeline = buildGameClockTimeline(
      {
        time: 180,
        increment: 2,
        whiteTime: null,
        blackTime: null,
        type: "blitz",
        startPly: 0,
        moveClocksMs: [180_000, 180_000, 177_000, 172_000],
        whiteTimeLeftMs: 177_000,
        blackTimeLeftMs: 172_000,
        endReason: "resignation",
        result: "white_win",
      },
      4
    );

    expect(timeline).not.toBeNull();
    expect(timeline!.positions).toEqual([
      { whiteMs: 180_000, blackMs: 180_000, mover: null },
      { whiteMs: 180_000, blackMs: 180_000, mover: "white" },
      { whiteMs: 180_000, blackMs: 180_000, mover: "black" },
      { whiteMs: 177_000, blackMs: 180_000, mover: "white" },
      { whiteMs: 177_000, blackMs: 172_000, mover: "black" },
    ]);
    expect(timeline!.moves.map((m) => m.spentMs)).toEqual([0, 0, 5_000, 10_000]);
  });

  it("handles time odds, startPly, and final timeout clocks", () => {
    const timeline = buildGameClockTimeline(
      {
        time: 300,
        increment: 0,
        whiteTime: 300,
        blackTime: 120,
        type: "blitz",
        startPly: 2,
        moveClocksMs: [300_000, 120_000, 300_000, 120_000, 290_000],
        whiteTimeLeftMs: 290_000,
        blackTimeLeftMs: 0,
        endReason: "timeout",
        result: "white_win",
      },
      5
    );

    expect(timeline).not.toBeNull();
    expect(timeline!.positions[0]).toEqual({ whiteMs: 300_000, blackMs: 120_000, mover: null });
    expect(timeline!.moves.map((m) => m.spentMs)).toEqual([0, 0, 0, 0, 10_000]);
    expect(timeline!.positions[5]).toEqual({ whiteMs: 290_000, blackMs: 0, mover: "white" });
  });

  it("parses PGN [%clk] comments and builds a timeline", () => {
    const pgn = `[TimeControl "180+2"]

1. e4 { [%clk 0:03:00] } e5 { [%clk 0:03:00] } 2. Nf3 { [%clk 0:02:56.5] } Nc6 { [%clk 0:02:50] } *`;
    const parsed = parsePgn(pgn);
    const line = getGameLine(parsed.root).map((e) => e.node);
    const timeline = buildPgnClockTimeline(line, parsed.headers.TimeControl);

    expect(parseTimeControlHeader("180+2")).toEqual({ time: 180, increment: 2 });
    expect(parseClkComment("{ [%clk 0:02:56.5] }")).toBe(176_500);
    expect(formatClkTag(176_500)).toBe("0:02:56.5");
    expect(timeline).not.toBeNull();
    expect(timeline!.moves.map((m) => m.spentMs)).toEqual([0, 0, 5_500, 12_000]);
  });

  it("formats spent times cleanly", () => {
    expect(formatSpentTime(0)).toBe("0.0s");
    expect(formatSpentTime(450)).toBe("0.5s");
    expect(formatSpentTime(14_200)).toBe("14.2s");
    expect(formatSpentTime(75_000)).toBe("1m 15s");
  });
});
