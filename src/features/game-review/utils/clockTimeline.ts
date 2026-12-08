import { LOW_TIME_THRESHOLDS } from "@/constants/time";
import type { AnalysisNode } from "@/features/archive-game/types/analysis.types";
import { parseTimeControlHeader } from "@/features/archive-game/utils/pgn";
import type { StoredGame, TimeControlType } from "@/types";
import type { Side } from "../types";

export interface ClockSnapshot {
  whiteMs: number;
  blackMs: number;
  /** The side whose move created this position (null at the starting position) */
  mover: Side | null;
}

export interface MoveTimeEntry {
  /** 0-based move index (position index = index + 1) */
  index: number;
  side: Side;
  /** Time spent thinking on this move in ms */
  spentMs: number;
  /** Mover's remaining clock in ms right after this move */
  remainingMs: number;
}

export interface ClockTimeline {
  /** Per-position clocks indexed 0..N (0 = start position) */
  positions: ClockSnapshot[];
  /** Per-move think times indexed 0..N-1 */
  moves: MoveTimeEntry[];
  /** Threshold below which a clock is considered in time trouble */
  lowTimeMs: number;
}

function lowTimeForSeconds(seconds: number, type?: TimeControlType | null): number {
  if (type) return LOW_TIME_THRESHOLDS[type];
  if (seconds < 180) return LOW_TIME_THRESHOLDS.bullet;
  if (seconds < 600) return LOW_TIME_THRESHOLDS.blitz;
  return LOW_TIME_THRESHOLDS.rapid;
}

/**
 * Builds the per-ply clock snapshots and per-move spent times for a stored
 * Gambitio game. Returns null when the game is untimed (bot games) or was
 * recorded before per-move clocks were stored.
 */
export function buildGameClockTimeline(
  game: Pick<
    StoredGame,
    "time" | "increment" | "whiteTime" | "blackTime" | "type" | "startPly" | "moveClocksMs" | "whiteTimeLeftMs" | "blackTimeLeftMs" | "endReason" | "result"
  >,
  moveCount: number
): ClockTimeline | null {
  if (game.time === null || !game.moveClocksMs || game.moveClocksMs.length === 0) return null;

  const whiteStartMs = (game.whiteTime ?? game.time) * 1000;
  const blackStartMs = (game.blackTime ?? game.time) * 1000;
  const incrementMs = Math.max(0, game.increment) * 1000;
  const startPly = game.startPly ?? 0;
  const count = Math.min(moveCount, game.moveClocksMs.length);
  if (count === 0) return null;

  const positions: ClockSnapshot[] = [{ whiteMs: whiteStartMs, blackMs: blackStartMs, mover: null }];
  const moves: MoveTimeEntry[] = [];

  let whiteMs = whiteStartMs;
  let blackMs = blackStartMs;

  for (let i = 0; i < count; i++) {
    const side: Side = i % 2 === 0 ? "white" : "black";
    const remainingMs = Math.max(0, game.moveClocksMs[i]!);
    const prevMs = side === "white" ? whiteMs : blackMs;
    // Live games don't start the clock until both sides have made a move after startPly
    const clockWasRunning = i >= startPly + 2;
    const spentMs = clockWasRunning ? Math.max(0, prevMs - remainingMs + incrementMs) : 0;

    if (side === "white") whiteMs = remainingMs;
    else blackMs = remainingMs;

    positions.push({ whiteMs, blackMs, mover: side });
    moves.push({ index: i, side, spentMs, remainingMs });
  }

  // If the game ended on time (or someone resigned/agreed draw after spending
  // time on their turn), reflect the final recorded clock on the last position
  // for the side whose flag fell so the final position shows 0:00.
  if (count === moveCount && (game.endReason === "timeout" || game.endReason === "timeout_vs_insufficient_material")) {
    const lastPos = positions[positions.length - 1]!;
    positions[positions.length - 1] = {
      ...lastPos,
      whiteMs: game.whiteTimeLeftMs != null ? Math.max(0, game.whiteTimeLeftMs) : lastPos.whiteMs,
      blackMs: game.blackTimeLeftMs != null ? Math.max(0, game.blackTimeLeftMs) : lastPos.blackMs,
    };
  }

  return {
    positions,
    moves,
    lowTimeMs: lowTimeForSeconds(game.time, game.type),
  };
}

/**
 * Builds a clock timeline from an imported PGN whose main-line moves carry
 * `[%clk ...]` annotations (e.g. Lichess / Chess.com / Gambitio exports).
 */
export function buildPgnClockTimeline(
  lineNodes: Pick<AnalysisNode, "clockMs" | "ply">[],
  timeControlHeader?: string
): ClockTimeline | null {
  if (lineNodes.length === 0) return null;
  const hasAnyClock = lineNodes.some((node) => node.clockMs !== undefined);
  if (!hasAnyClock) return null;

  const tc = parseTimeControlHeader(timeControlHeader);
  const firstWhite = lineNodes.find((n) => n.ply % 2 === 1 && n.clockMs !== undefined)?.clockMs;
  const firstBlack = lineNodes.find((n) => n.ply % 2 === 0 && n.clockMs !== undefined)?.clockMs;
  const whiteStartMs = tc ? tc.time * 1000 : (firstWhite ?? firstBlack ?? 0);
  const blackStartMs = tc ? tc.time * 1000 : (firstBlack ?? firstWhite ?? 0);
  const incrementMs = tc ? tc.increment * 1000 : 0;

  const positions: ClockSnapshot[] = [{ whiteMs: whiteStartMs, blackMs: blackStartMs, mover: null }];
  const moves: MoveTimeEntry[] = [];

  let whiteMs = whiteStartMs;
  let blackMs = blackStartMs;

  for (let i = 0; i < lineNodes.length; i++) {
    const node = lineNodes[i]!;
    const side: Side = node.ply % 2 === 1 ? "white" : "black";
    const prevMs = side === "white" ? whiteMs : blackMs;
    const remainingMs = node.clockMs !== undefined ? Math.max(0, node.clockMs) : prevMs;
    const spentMs = node.clockMs !== undefined && i >= 2 ? Math.max(0, prevMs - remainingMs + incrementMs) : 0;

    if (side === "white") whiteMs = remainingMs;
    else blackMs = remainingMs;

    positions.push({ whiteMs, blackMs, mover: side });
    moves.push({ index: i, side, spentMs, remainingMs });
  }

  return {
    positions,
    moves,
    lowTimeMs: lowTimeForSeconds(tc?.time ?? Math.round(Math.max(whiteStartMs, blackStartMs) / 1000)),
  };
}

/** Human-friendly duration for move think time: "0.4s", "14.2s", "1m 12s". */
export function formatSpentTime(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 100) return "0.0s";
  if (safe < 60_000) {
    return `${(safe / 1000).toFixed(1)}s`;
  }
  const totalSeconds = Math.round(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}
