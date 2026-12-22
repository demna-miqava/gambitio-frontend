import { MoveUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useAnalysis } from "../contexts/EngineAnalysisContext";

interface BestMoveArrowToggleProps {
  className?: string;
  /** Whether a best-move source is available (defaults to `engineEnabled`) */
  available?: boolean;
}

/**
 * Icon toggle for showing or hiding the best move as a board arrow.
 * Disabled while neither the live engine nor a completed game review is available.
 */
export const BestMoveArrowToggle = ({ className, available }: BestMoveArrowToggleProps) => {
  const { engineEnabled, showBestMoveArrow, setShowBestMoveArrow } = useAnalysis();
  const enabled = available ?? engineEnabled;
  const active = enabled && showBestMoveArrow;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Best move arrow"
          aria-pressed={showBestMoveArrow}
          disabled={!enabled}
          onClick={() => setShowBestMoveArrow(!showBestMoveArrow)}
          className={cn(
            "size-7 disabled:opacity-40",
            active
              ? "bg-accent text-foreground"
              : "text-muted-foreground hover:text-foreground",
            className
          )}
        >
          <MoveUpRight aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {showBestMoveArrow ? "Hide best move arrow" : "Show best move arrow"}
      </TooltipContent>
    </Tooltip>
  );
};
