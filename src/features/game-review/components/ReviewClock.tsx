import { ClockFace } from "@/features/game/components/ClockFace";
import { formatClock } from "@/features/game/utils/time-formatter";
import type { Side } from "../types";

interface ReviewClockProps {
  side: Side;
  ms: number;
  /** True for the side whose move just changed the clock (or whose turn it is) */
  active?: boolean;
  lowTimeMs: number;
}

/** Static clock badge shown beside each player row while stepping through a game. */
export const ReviewClock = ({ side, ms, active = false, lowTimeMs }: ReviewClockProps) => {
  const formatted = formatClock(ms);
  const label = `${side === "white" ? "White" : "Black"} clock on this move: ${formatted}`;
  return (
    <ClockFace
      role={null}
      ariaLabel={label}
      active={active}
      lowTime={ms <= lowTimeMs}
    >
      {formatted}
    </ClockFace>
  );
};
