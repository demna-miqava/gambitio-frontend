import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Link2, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedRadioGroup, type SegmentedOption } from "@/components/SegmentedRadioGroup";
import { getChallengeRoute } from "@/constants/routes";
import type { PlayerColorOption } from "@/types/game.types";
import { formatTimeControl, formatTimeOdds } from "@/utils/timeControl";
import { useGameSetup } from "@/features/create-game/GameSetupContext";
import { TimeControlsSection } from "@/features/create-game/components/TimeControlsSection";
import { Custom } from "@/features/create-game/components/sections/Custom";
import { RatingSection } from "@/features/create-game/components/sections/friend-invite/RatingSection";
import { MoreOptionsSection } from "@/features/create-game/components/sections/friend-invite/MoreOptionsSection";
import { TimeOddsSection } from "@/features/create-game/components/sections/friend-invite/TimeOddsSection";
import { MatchFormatSection } from "@/features/create-game/components/sections/friend-invite/MatchFormatSection";
import { OpeningPicker } from "@/features/create-game/components/sections/OpeningPicker";
import {
  extraOptionsSummary,
  planChallenge,
  type MatchFormat,
  type Rating,
  type SeriesLength,
  type TimeOdds,
} from "@/features/create-game/utils/challengePlan";
import { isMirrorMatch, timedMatchLabel } from "@/features/series/utils/seriesFormat";
import {
  useCancelOpenChallenge,
  useCreateOpenChallenge,
  useMyOpenChallenge,
} from "../hooks/useOpenChallenge";
import type { OpenChallenge } from "@/services/openChallenges";

const COLOR_CHOICES: SegmentedOption<PlayerColorOption>[] = [
  { value: "white", label: "White" },
  { value: "random", label: "Random" },
  { value: "black", label: "Black" },
];

const DEFAULT_MATCH_MINUTES = 15;

export const openChallengeUrl = (token: string): string =>
  `${window.location.origin}${getChallengeRoute(token)}`;

export const describeOpenChallengeTerms = (challenge: OpenChallenge): string => {
  const timeText =
    challenge.challengerTime !== null && challenge.challengedTime !== null
      ? formatTimeOdds(challenge.challengerTime, challenge.challengedTime, challenge.increment)
      : formatTimeControl(challenge.time, challenge.increment);
  const formatText =
    challenge.matchMinutes !== null
      ? timedMatchLabel(challenge.matchMinutes)
      : isMirrorMatch(challenge.bestOf)
        ? "Mirror match"
        : challenge.bestOf > 1
          ? `Best of ${challenge.bestOf}`
          : null;
  const colorText =
    challenge.challengerColor === "random"
      ? "Random colors"
      : `You play ${challenge.challengerColor}`;
  return [
    timeText,
    challenge.rated ? "Rated" : "Casual",
    formatText,
    colorText,
    challenge.opening?.name ?? null,
  ]
    .filter(Boolean)
    .join(" · ");
};

/**
 * Lets any player create a shareable challenge URL (/challenge/<token>) right
 * from the "A friend" tab — even if they have no friends added yet.
 */
export const OpenChallengeLinkCard = () => {
  const { data: activeLink } = useMyOpenChallenge();
  const createMutation = useCreateOpenChallenge();
  const cancelMutation = useCancelOpenChallenge();

  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const { timeControl, startingOpening, setStartingOpening } = useGameSetup();
  const [colorChoice, setColorChoice] = useState<PlayerColorOption>("random");
  const [format, setFormat] = useState<MatchFormat>("single");
  const [seriesLength, setSeriesLength] = useState<SeriesLength>("3");
  const [pickedMinutes, setPickedMinutes] = useState<number>(DEFAULT_MATCH_MINUTES);
  const [odds, setOdds] = useState<TimeOdds>("even");
  const [rating, setRating] = useState<Rating>("rated");
  const [pickedClock, setPickedClock] = useState<number | null>(null);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const url = activeLink ? openChallengeUrl(activeLink.token) : "";
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copyUrl = async (targetUrl: string) => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2_000);
      toast.success("Challenge link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  const shareUrl = async () => {
    if (!activeLink) return;
    try {
      await navigator.share({
        title: "Play chess with me on Gambitio",
        text: describeOpenChallengeTerms(activeLink),
        url,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        void copyUrl(url);
      }
    }
  };

  const plan = planChallenge({
    friendId: 0,
    color: colorChoice,
    time: timeControl.time,
    increment: timeControl.increment,
    format,
    seriesLength,
    matchMinutes: pickedMinutes,
    odds,
    pickedClock,
    rating,
    openingId: startingOpening?.id ?? null,
  });

  const handleCreate = () => {
    createMutation.mutate(
      {
        time: timeControl.time,
        increment: timeControl.increment,
        ...(plan.hasOdds && plan.ownTime !== undefined && plan.friendTime !== undefined
          ? { ownTime: plan.ownTime, opponentTime: plan.friendTime }
          : {}),
        color: colorChoice,
        bestOf: plan.bestOf,
        rated: plan.rated,
        openingId: startingOpening?.id ?? null,
        matchMinutes: plan.matchMinutes,
      },
      {
        onSuccess: (created) => {
          setOpen(false);
          void copyUrl(openChallengeUrl(created.token));
        },
      }
    );
  };

  if (activeLink) {
    return (
      <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Link2 className="size-4 text-primary" aria-hidden="true" />
              Challenge link ready
            </p>
            <p className="text-xs text-muted-foreground">{describeOpenChallengeTerms(activeLink)}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label="Cancel challenge link"
            disabled={cancelMutation.isPending}
            onClick={() => cancelMutation.mutate(activeLink.token)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Input
            readOnly
            value={url}
            aria-label="Challenge link URL"
            onFocus={(e) => e.currentTarget.select()}
            className="h-9 font-mono text-xs bg-background"
          />
          <Button type="button" size="sm" variant="secondary" onClick={() => void copyUrl(url)}>
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </Button>
          {canNativeShare && (
            <Button type="button" size="icon" variant="outline" className="size-9 shrink-0" onClick={() => void shareUrl()} aria-label="Share challenge link">
              <Share2 className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Anyone with this link can join right away.</span>
          <Link
            to={getChallengeRoute(activeLink.token)}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
          >
            Open
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Link2 className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">Challenge anyone with a link</span>
            <span className="block truncate text-xs text-muted-foreground">
              Share a URL on WhatsApp, Discord, or chat — no friend request needed
            </span>
          </span>
        </span>
        {open ? (
          <ChevronUp className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-border px-3.5 py-4">
          <div className="space-y-3">
            <TimeControlsSection
              onCustom={() => setIsCustomOpen((v) => !v)}
              isCustomOpen={isCustomOpen}
            />
            {isCustomOpen && (
              <div className="rounded-xl bg-muted/50 p-4">
                <Custom onDone={() => setIsCustomOpen(false)} />
              </div>
            )}
          </div>

          <RatingSection plan={plan} rating={rating} onRatingChange={setRating} />

          <div className="space-y-2">
            <span className="text-xs font-medium text-muted-foreground">Your color</span>
            <SegmentedRadioGroup
              label="Your color"
              value={colorChoice}
              onValueChange={setColorChoice}
              options={COLOR_CHOICES}
            />
          </div>

          <MoreOptionsSection
            open={isMoreOpen || !plan.fitsMatch}
            onOpenChange={setIsMoreOpen}
            summary={extraOptionsSummary(plan, startingOpening?.name ?? null)}
          >
            <TimeOddsSection
              plan={plan}
              odds={odds}
              onOddsChange={setOdds}
              onClockChange={setPickedClock}
              friendName="Opponent"
            />
            <MatchFormatSection
              plan={plan}
              format={format}
              onFormatChange={setFormat}
              seriesLength={seriesLength}
              onSeriesLengthChange={setSeriesLength}
              onMatchMinutesChange={setPickedMinutes}
              time={timeControl.time}
              increment={timeControl.increment}
            />
            <OpeningPicker value={startingOpening?.id ?? null} onChange={setStartingOpening} />
          </MoreOptionsSection>

          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={createMutation.isPending || !plan.fitsMatch}
            onClick={handleCreate}
          >
            <Link2 className="size-4" aria-hidden="true" />
            {createMutation.isPending ? "Creating link…" : "Create & copy challenge link"}
          </Button>
        </div>
      )}
    </div>
  );
};
