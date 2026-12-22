import { useEffect, useRef } from "react";
import { Chessground } from "@lichess-org/chessground";
import { attachKnightArrows } from "@/features/game/utils/knightArrows";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.brown.css";
import "@/assets/pieces/chessground.merida.css";
import { cn } from "@/lib/utils";

// A position from the Italian Game, for illustration
const DEFAULT_FEN = "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5";
// One array for every render: the board is built again whenever it changes
const DEFAULT_LAST_MOVE: [string, string] = ["c2", "c3"];

/** Non-interactive board used for illustration on marketing/auth pages. */
export const DecorativeBoard = ({
  fen = DEFAULT_FEN,
  lastMove = DEFAULT_LAST_MOVE,
  className,
}: {
  fen?: string;
  lastMove?: [string, string];
  className?: string;
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const cg = Chessground(ref.current, {
      fen,
      viewOnly: true,
      coordinates: false,
      lastMove: lastMove as never,
      drawable: {
        visible: true,
        autoShapes: [{ orig: "f6", dest: "e4", brush: "green" } as never],
      },
    });
    const detachKnightArrows = attachKnightArrows(cg);
    return () => {
      detachKnightArrows();
      cg.destroy();
    };
  }, [fen, lastMove]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "board-frame relative aspect-square w-full",
        className
      )}
    >
      <div ref={ref} className="h-full w-full" />
    </div>
  );
};
