import { useEffect } from "react";
import type { Key } from "@lichess-org/chessground/types";
import { useChessBoardContext } from "@/features/game/contexts/ChessBoardContext";
import { useAnalysis } from "../contexts/EngineAnalysisContext";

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

  useEffect(() => {
    const cg = cgRef.current;
    if (!cg) return;
    cg.setAutoShapes(
      best && best.length >= 4
        ? [{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: "paleBlue" }]
        : []
    );
  }, [cgRef, best]);

  useEffect(() => {
    const cg = cgRef.current;
    return () => {
      cg?.setAutoShapes([]);
    };
  }, [cgRef]);
};
