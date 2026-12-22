import { cn } from "@/lib/utils";
import type { MoveReview } from "../types";
import { CLASSIFICATION_META } from "../classificationMeta";
import { toWinPercent } from "../utils/winChance";
import { formatSpentTime } from "../utils/clockTimeline";

interface SelectedMoveNoteProps {
  /** Review of the move leading to the current position, if it's a game move */
  move: MoveReview | undefined;
  label: string | undefined;
  /** -1 in a variation, 0 at the start */
  currentIndex: number;
  /** Think time spent on this move, if clocks were recorded */
  spentMs?: number | null;
  /** Play the suggested best move as a variation from the position before `move` */
  onPlayBest?: () => void;
}

const ARTICLE: Record<MoveReview["classification"], string> = {
  best: "the best move",
  good: "a good move",
  inaccuracy: "an inaccuracy",
  mistake: "a mistake",
  blunder: "a blunder",
};

/** What the review says about the move on the board, including the engine's preferred move. */
export const SelectedMoveNote = ({ move, label, currentIndex, spentMs, onPlayBest }: SelectedMoveNoteProps) => {
  let content;
  if (currentIndex < 0) {
    content = <span className="text-muted-foreground">You're in a variation. The review covers the moves played in the game.</span>;
  } else if (!move || !label) {
    content = <span className="text-muted-foreground">Go to a move to see how it was judged.</span>;
  } else if (move.forced) {
    content = (
      <>
        <span className="font-medium">{label}</span> was the only legal move.
      </>
    );
  } else {
    const meta = CLASSIFICATION_META[move.classification];
    const before = Math.round(toWinPercent(move.winChanceBefore));
    const after = Math.round(toWinPercent(move.winChanceAfter));
    content = (
      <>
        <span className="font-medium">{label}</span> is{" "}
        <span className={cn("font-medium", meta.textClass)}>{ARTICLE[move.classification]}</span>.
        {move.bestMoveSan && (
          <>
            {" "}
            Best was{" "}
            {onPlayBest && move.bestMoveUci ? (
              <button
                type="button"
                onClick={onPlayBest}
                title={`Play ${move.bestMoveSan} as a variation`}
                className="cursor-pointer rounded-xs font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-2 transition-colors hover:text-primary hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {move.bestMoveSan}
              </button>
            ) : (
              <span className="font-medium">{move.bestMoveSan}</span>
            )}
            .
          </>
        )}
        <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
          {move.side === "white" ? "White" : "Black"}'s winning chances: {before}% → {after}%
          {spentMs != null && ` · ${formatSpentTime(spentMs)} spent`}
        </span>
      </>
    );
  }

  return (
    <p className="min-h-10 text-sm" aria-live="polite">
      {content}
    </p>
  );
};
