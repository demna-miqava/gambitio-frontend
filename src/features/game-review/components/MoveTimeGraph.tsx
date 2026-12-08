import { useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { formatClock } from "@/features/game/utils/time-formatter";
import type { MoveReview } from "../types";
import { CLASSIFICATION_META, isFlagged } from "../classificationMeta";
import { formatSpentTime, type ClockTimeline } from "../utils/clockTimeline";

interface MoveTimeGraphProps {
  timeline: ClockTimeline;
  /** Optional move reviews (when Stockfish review is ready) to tint flagged blunders */
  moves?: MoveReview[];
  /** Label per position: "Start", then "1. e4", "1... e5", … */
  labels: string[];
  /** Position shown on the board, or -1 when in a variation */
  currentIndex: number;
  onSelect: (index: number) => void;
  /** Short graph without the readout row above it (desktop analysis panel) */
  compact?: boolean;
}

function describe(labels: string[], timeline: ClockTimeline, index: number): string {
  if (index <= 0) return `${labels[0] ?? "Start"}, starting clocks`;
  const entry = timeline.moves[index - 1];
  if (!entry) return labels[index] ?? "";
  return `${labels[index] ?? ""}, spent ${formatSpentTime(entry.spentMs)}, ${formatClock(entry.remainingMs)} left`;
}

/**
 * Time spent on each move across the game: white's bars rise above the center
 * line and black's bars hang below it. Uses a square-root scale so ordinary
 * moves remain readable alongside a single long think. Click or use arrow keys
 * to jump to any move.
 */
export const MoveTimeGraph = ({
  timeline,
  moves,
  labels,
  currentIndex,
  onSelect,
  compact = false,
}: MoveTimeGraphProps) => {
  const [hover, setHover] = useState<number | null>(null);
  const last = timeline.positions.length - 1;

  const maxSpentMs = useMemo(() => {
    const peak = timeline.moves.reduce((acc, m) => Math.max(acc, m.spentMs), 0);
    return Math.max(peak, 1_000);
  }, [timeline.moves]);

  const x = (i: number) => (last === 0 ? 50 : (i / last) * 100);

  const indexAt = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
    return Math.max(0, Math.min(last, Math.round(ratio * last)));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = currentIndex < 0 ? 0 : currentIndex;
    const next =
      event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? from - 1
        : event.key === "ArrowRight" || event.key === "ArrowUp"
          ? from + 1
          : event.key === "PageDown"
            ? from - 10
            : event.key === "PageUp"
              ? from + 10
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? last
                  : null;
    if (next === null) return;
    event.preventDefault();
    onSelect(Math.max(0, Math.min(last, next)));
  };

  const shown = hover ?? (currentIndex >= 0 ? currentIndex : null);
  const shownEntry = shown !== null && shown > 0 ? timeline.moves[shown - 1] : undefined;
  const barWidth = Math.max(0.8, Math.min(3.5, 92 / Math.max(1, timeline.moves.length)));

  return (
    <div className={cn(!compact && "space-y-1.5")}>
      <div
        className={cn("flex h-5 items-center justify-between gap-2 text-xs text-muted-foreground", compact && "hidden")}
        aria-hidden="true"
      >
        <span className="truncate">
          {shown !== null ? (
            <>
              <span className="font-medium text-foreground">{labels[shown]}</span>
              {shownEntry && (
                <span className="ml-1.5 tabular-nums text-muted-foreground">
                  {formatSpentTime(shownEntry.spentMs)}
                </span>
              )}
            </>
          ) : (
            "Move times"
          )}
        </span>
        {shownEntry && (
          <span className="shrink-0 font-medium tabular-nums text-foreground">
            {formatClock(shownEntry.remainingMs)} left
          </span>
        )}
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label="Move time graph. Use the arrow keys to go to a move."
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={Math.max(0, currentIndex)}
        aria-valuetext={currentIndex >= 0 ? describe(labels, timeline, currentIndex) : "In a variation"}
        onKeyDown={handleKeyDown}
        onPointerMove={(e) => setHover(indexAt(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => onSelect(indexAt(e))}
        className={cn(
          "relative w-full cursor-pointer touch-pan-y select-none overflow-hidden rounded-md bg-neutral-700/90",
          compact ? "h-16" : "h-30",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        )}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
          <line
            x1={0}
            x2={100}
            y1={50}
            y2={50}
            className="stroke-neutral-500"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {timeline.moves.map((entry) => {
            const posIndex = entry.index + 1;
            const cx = x(posIndex);
            const scaled = Math.sqrt(entry.spentMs / maxSpentMs) * 44;
            const height = entry.spentMs > 0 ? Math.max(2, scaled) : 0;
            if (height <= 0) return null;
            const isWhite = entry.side === "white";
            const y = isWhite ? 50 - height : 50;
            const reviewMove = moves?.[entry.index];
            const flagged = reviewMove && isFlagged(reviewMove.classification);
            const isActive = posIndex === currentIndex;
            const fillClass = isActive
              ? "fill-primary"
              : flagged && reviewMove.classification === "blunder"
                ? "fill-rose-400"
                : flagged && reviewMove.classification === "mistake"
                  ? "fill-amber-400"
                  : isWhite
                    ? "fill-neutral-100"
                    : "fill-neutral-900";
            return (
              <rect
                key={entry.index}
                x={Math.max(0, Math.min(100 - barWidth, cx - barWidth / 2))}
                y={y}
                width={barWidth}
                height={height}
                className={fillClass}
              />
            );
          })}
        </svg>

        {compact && hover !== null && (
          <span
            className="pointer-events-none absolute top-1 left-1 flex max-w-[calc(100%-0.5rem)] items-center gap-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[11px] leading-4 text-foreground shadow-sm"
            aria-hidden="true"
          >
            <span className="truncate font-medium">{labels[hover]}</span>
            {shownEntry && (
              <>
                <span className="tabular-nums text-muted-foreground">{formatSpentTime(shownEntry.spentMs)}</span>
                <span className="tabular-nums text-muted-foreground">· {formatClock(shownEntry.remainingMs)}</span>
              </>
            )}
          </span>
        )}
        {hover !== null && hover !== currentIndex && (
          <span
            className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-sky-400/80"
            style={{ left: `${x(hover)}%` }}
            aria-hidden="true"
          />
        )}
        {currentIndex >= 0 && (
          <span
            className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary"
            style={{ left: `${x(currentIndex)}%` }}
            aria-hidden="true"
          />
        )}

        {moves?.map((move) => {
          if (!isFlagged(move.classification)) return null;
          const index = move.index + 1;
          const entry = timeline.moves[move.index];
          if (!entry) return null;
          const scaled = Math.sqrt(entry.spentMs / maxSpentMs) * 44;
          const top = entry.side === "white" ? Math.max(8, 50 - scaled) : Math.min(92, 50 + scaled);
          return (
            <span
              key={move.index}
              className={cn(
                "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-neutral-800",
                compact ? "size-1.5 ring-1" : "size-2 ring-[1.5px]",
                CLASSIFICATION_META[move.classification].dotClass
              )}
              style={{ left: `${x(index)}%`, top: `${top}%` }}
              aria-hidden="true"
            />
          );
        })}
      </div>
    </div>
  );
};
