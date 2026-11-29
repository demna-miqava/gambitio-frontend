import { useCallback, useEffect, useState } from "react";
import { useArrowKeyNavigation } from "./useArrowKeyNavigation";

export const useMoveNavigation = (totalMoves: number) => {
  // null means at current position, number means viewing history
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);

  const isViewingHistory = viewingIndex !== null;
  const currentIndex = viewingIndex ?? totalMoves;
  const isAtStart = currentIndex === 0;
  const isAtEnd = currentIndex === totalMoves;

  // When new moves come in, return to current position
  useEffect(() => {
    // Always return to current position when totalMoves changes
    setViewingIndex(null);
  }, [totalMoves]);

  // Before the first move the start is the current position, not history
  const goToFirstMove = useCallback(() => {
    setViewingIndex(totalMoves === 0 ? null : 0);
  }, [totalMoves]);

  const goToPreviousMove = useCallback(() => {
    setViewingIndex((prev) => {
      if (totalMoves === 0) return null;
      const current = prev ?? totalMoves;
      return Math.max(0, current - 1);
    });
  }, [totalMoves]);

  const goToNextMove = useCallback(() => {
    setViewingIndex((prev) => {
      const current = prev ?? totalMoves;
      if (current >= totalMoves) return null; // Already at the end
      const next = current + 1;
      // If we've reached the current position, set to null
      return next >= totalMoves ? null : next;
    });
  }, [totalMoves]);

  const goToLastMove = useCallback(() => {
    setViewingIndex(null); // null = current position
  }, []);

  /** Shows the position after `moveCount` moves (0 = start) */
  const goToMove = useCallback(
    (moveCount: number) => {
      const clamped = Math.max(0, Math.min(moveCount, totalMoves));
      setViewingIndex(clamped === totalMoves ? null : clamped);
    },
    [totalMoves]
  );

  useArrowKeyNavigation({
    onLeft: goToPreviousMove,
    onRight: goToNextMove,
    onUp: goToFirstMove,
    onDown: goToLastMove,
  });

  return {
    currentIndex,
    viewingIndex,
    isViewingHistory,
    goToFirstMove,
    goToPreviousMove,
    goToNextMove,
    goToLastMove,
    goToMove,
    isAtStart,
    isAtEnd,
  };
};
