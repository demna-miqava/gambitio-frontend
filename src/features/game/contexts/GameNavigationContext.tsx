import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useChessBoardContext } from "./ChessBoardContext";
import { Chess } from "chess.js";
import { calculateLegalMoves } from "../utils/board-utils";
import { fenAfter, lastMoveSquares } from "../utils/moveHistory";
import { useMoveNavigation } from "../hooks/useMoveNavigation";

interface GameNavigationContextValue {
  goToFirstMove: () => void;
  goToPreviousMove: () => void;
  goToNextMove: () => void;
  goToLastMove: () => void;
  /** Shows the position after `moveCount` moves (0 = start) */
  goToMove: (moveCount: number) => void;
  isAtStart: boolean;
  isAtEnd: boolean;
  viewingIndex: number | null;
  currentIndex: number;
  isViewingHistory: boolean;
}

const GameNavigationContext = createContext<GameNavigationContextValue | null>(
  null
);

interface GameNavigationProviderProps {
  children: ReactNode;
}

export const GameNavigationProvider = ({
  children,
}: GameNavigationProviderProps) => {
  // `moves` is state, so this re-renders whenever moves are loaded
  const { chessRef, cgRef, color, isArchiveMode, inputLocked, moves, getMoves } =
    useChessBoardContext();
  const totalMoves = moves.length;

  const {
    goToFirstMove,
    goToPreviousMove,
    goToNextMove,
    goToLastMove,
    goToMove,
    isAtStart,
    isAtEnd,
    viewingIndex,
    currentIndex,
    isViewingHistory,
  } = useMoveNavigation(totalMoves);

  // Whether the board showed an earlier position, the last time this ran
  const wasViewingHistoryRef = useRef(false);

  // Handle navigation - runs when user explicitly navigates
  useEffect(() => {
    if (!chessRef.current || !cgRef.current) return;

    const history = getMoves();
    const wasViewingHistory = wasViewingHistoryRef.current;
    wasViewingHistoryRef.current = isViewingHistory;

    if (isViewingHistory) {
      // Viewing a historical position: the one after currentIndex moves
      const tempChess = new Chess(fenAfter(history, currentIndex));
      const shownMove = history[currentIndex - 1];

      // A premove was made for the live position: it isn't played from
      // behind an earlier one (cg.set keeps it)
      cgRef.current.cancelPremove();
      // Update the board to show this historical position
      cgRef.current.set({
        fen: tempChess.fen(),
        movable: {
          color: isArchiveMode ? "both" : undefined, // Allow moves in archive mode
          dests: isArchiveMode ? calculateLegalMoves(tempChess) : new Map(),
        },
        check: tempChess.inCheck(),
        turnColor: tempChess.turn() === "w" ? "white" : "black",
        lastMove: shownMove ? [shownMove.from, shownMove.to] : undefined,
      });
    } else if (wasViewingHistory) {
      // User navigated back to current position - restore the live board
      // state. Only then: at the live position whoever changes it (a move, a
      // resync, a lock) syncs the board itself. Redoing it on every move
      // would put back a premove Chessground just played, before its move
      // event (deferred by a timeout) reaches the game, and re-enable the
      // board under a premove's promotion picker.
      const playerColorCode = color === "white" ? "w" : "b";
      const isMyTurn = chessRef.current.turn() === playerColorCode;
      const canMove = isArchiveMode || !inputLocked;

      cgRef.current.set({
        fen: chessRef.current.fen(),
        movable: {
          color: isArchiveMode ? "both" : inputLocked ? undefined : color,
          dests:
            canMove && (isArchiveMode || isMyTurn)
              ? calculateLegalMoves(chessRef.current)
              : new Map(),
        },
        check: chessRef.current.inCheck(),
        turnColor: chessRef.current.turn() === "w" ? "white" : "black",
        lastMove: lastMoveSquares(history),
      });
    }
  }, [
    chessRef,
    cgRef,
    getMoves,
    isViewingHistory,
    currentIndex,
    color,
    isArchiveMode,
    inputLocked,
  ]);

  const value = useMemo<GameNavigationContextValue>(() => ({
    goToFirstMove,
    goToPreviousMove,
    goToNextMove,
    goToLastMove,
    goToMove,
    isAtStart,
    isAtEnd,
    viewingIndex,
    currentIndex,
    isViewingHistory,
  }), [
    goToFirstMove,
    goToPreviousMove,
    goToNextMove,
    goToLastMove,
    goToMove,
    isAtStart,
    isAtEnd,
    viewingIndex,
    currentIndex,
    isViewingHistory
  ]);

  return (
    <GameNavigationContext.Provider value={value}>
      {children}
    </GameNavigationContext.Provider>
  );
};

/* eslint-disable-next-line */
export const useGameNavigation = () => {
  const context = useContext(GameNavigationContext);
  if (!context) {
    throw new Error(
      "useGameNavigation must be used within GameNavigationProvider"
    );
  }
  return context;
};
