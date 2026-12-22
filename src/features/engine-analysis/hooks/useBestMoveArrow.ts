import { useEffect } from "react";
import type { Key } from "@lichess-org/chessground/types";
import { useChessBoardContext } from "@/features/game/contexts/ChessBoardContext";
import { useAnalysis } from "../contexts/EngineAnalysisContext";

const UCI_MOVE_RE = /^([a-h][1-8])([a-h][1-8])[qrbn]?$/i;

const parseUciArrow = (uci: string | undefined): [Key, Key] | null => {
  if (!uci) return null;
  const match = UCI_MOVE_RE.exec(uci);
  if (!match) return null;
  const orig = match[1].toLowerCase() as Key;
  const dest = match[2].toLowerCase() as Key;
  return orig !== dest ? [orig, dest] : null;
};

/**
 * Draws the best move as an arrow on the board when the best-move arrow toggle
 * is enabled: prefers the live engine's top move for `fen`, falling back to
 * `fallbackBestMove` (e.g. a completed Game Review's best move for the current
 * position when the live engine is off). Clears the arrow otherwise.
 */
export const useBestMoveArrow = (fen: string, fallbackBestMove?: string) => {
  const { cgRef } = useChessBoardContext();
  const { engineEnabled, showBestMoveArrow, analysis } = useAnalysis();
  const engineBest =
    engineEnabled && analysis.fen === fen ? analysis.lines[0]?.pv[0] : undefined;
  const best = showBestMoveArrow ? (engineBest ?? fallbackBestMove) : undefined;
  const arrow = parseUciArrow(best);
  const orig = arrow?.[0];
  const dest = arrow?.[1];

  useEffect(() => {
    const cg = cgRef.current;
    if (!cg) return;
    cg.setAutoShapes(orig && dest ? [{ orig, dest, brush: "paleBlue" }] : []);
  }, [cgRef, orig, dest]);

  useEffect(() => {
    const cg = cgRef.current;
    return () => {
      if (cg && !cg.state?.dom?.destroyed) {
        cg.setAutoShapes([]);
      }
    };
  }, [cgRef]);
};
