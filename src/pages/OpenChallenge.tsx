import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BookOpen, Check, Clock, Copy, Link2, Share2, Swords, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandLogo } from "@/components/Brand";
import { FullScreenLoader } from "@/components/FullScreenLoader";
import { NotFound } from "@/components/NotFound";
import { PageContainer } from "@/components/PageContainer";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { ProvisionalMark } from "@/components/ProvisionalMark";
import { ROUTES, getChallengeRoute } from "@/constants/routes";
import { withRedirect } from "@/routes/redirect";
import { useUser } from "@/hooks/useUser";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isLinkOff, parseShareToken } from "@/features/shared-game";
import { formatTimeControl, formatTimeOdds } from "@/utils/timeControl";
import { isMirrorMatch, timedMatchLabel } from "@/features/series/utils/seriesFormat";
import {
  useAcceptOpenChallenge,
  useCancelOpenChallenge,
  useOpenChallengeByToken,
} from "@/features/open-challenge/hooks/useOpenChallenge";
import { openChallengeUrl } from "@/features/open-challenge/components/OpenChallengeLinkCard";
import type { OpenChallenge as OpenChallengeData } from "@/services/openChallenges";

const colorForAcceptor = (color: OpenChallengeData["challengerColor"]): string =>
  color === "white" ? "Black" : color === "black" ? "White" : "Random";

const formatLabel = (challenge: OpenChallengeData): string =>
  challenge.matchMinutes !== null
    ? timedMatchLabel(challenge.matchMinutes)
    : isMirrorMatch(challenge.bestOf)
      ? "Mirror match (2 games)"
      : challenge.bestOf > 1
        ? `Best of ${challenge.bestOf}`
        : "Single game";

const OpenChallenge = () => {
  const token = parseShareToken(useParams().token);
  const { id: myId, isAuthenticated, hasProfile } = useUser();
  const signedIn = isAuthenticated && hasProfile;
  const { data: challenge, isPending, error, refetch } = useOpenChallengeByToken(token ?? undefined);
  const acceptMutation = useAcceptOpenChallenge();
  const cancelMutation = useCancelOpenChallenge();

  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(copyTimer.current), []);

  useDocumentTitle(
    challenge
      ? `${challenge.challenger.username} challenges you to chess`
      : "Challenge link"
  );

  const here = token ? getChallengeRoute(token) : ROUTES.LANDING;
  const signInHref = withRedirect(ROUTES.AUTH.SIGN_IN, here);
  const signUpHref = withRedirect(ROUTES.AUTH.SIGN_UP, here);

  const linkOff = token === null || isLinkOff(error);
  const isCreator = signedIn && challenge !== undefined && myId === challenge.challenger.id;
  const fullUrl = challenge ? openChallengeUrl(challenge.token) : "";
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2_000);
      toast.success("Challenge link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  const shareLink = async () => {
    if (!challenge) return;
    try {
      await navigator.share({
        title: `${challenge.challenger.username} challenges you on Gambitio`,
        url: fullUrl,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") void copyLink();
    }
  };

  const content = linkOff ? (
    <NotFound
      code=""
      title="This challenge link isn't active"
      description="It may have already been accepted, cancelled by its creator, or expired."
      action={
        <Button asChild>
          <Link to={signedIn ? ROUTES.PLAY : ROUTES.LANDING}>
            {signedIn ? "Start a new game" : "Go to Gambitio"}
          </Link>
        </Button>
      }
    />
  ) : isPending ? (
    <FullScreenLoader height="h-[55vh] w-full" />
  ) : error || !challenge ? (
    <NotFound
      code=""
      title="Couldn't load this challenge"
      description="Check your connection and try again."
      action={<Button onClick={() => void refetch()}>Retry</Button>}
    />
  ) : (
    <div className="mx-auto w-full max-w-lg py-6 sm:py-10">
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex items-center gap-3.5">
          <PlayerAvatar
            username={challenge.challenger.username}
            avatarUrl={challenge.challenger.avatarUrl}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Open challenge
            </p>
            <h1 className="truncate font-display text-2xl text-foreground">
              {challenge.challenger.username}
              <span className="ml-2 text-base font-normal tabular-nums text-muted-foreground">
                {challenge.challenger.rating}
                <ProvisionalMark provisional={challenge.challenger.provisional} />
              </span>
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={
                  challenge.challenger.inGame
                    ? "size-2 rounded-full bg-amber-500"
                    : challenge.challenger.online
                      ? "size-2 rounded-full bg-emerald-500"
                      : "size-2 rounded-full bg-muted-foreground/40"
                }
                aria-hidden="true"
              />
              {challenge.challenger.inGame
                ? "Currently in another game"
                : challenge.challenger.online
                  ? "Online and ready to play"
                  : "Will be notified when you accept"}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-4 text-sm">
          <div className="space-y-0.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              Time control
            </dt>
            <dd className="font-medium tabular-nums text-foreground">
              {challenge.challengerTime !== null && challenge.challengedTime !== null
                ? formatTimeOdds(challenge.challengedTime, challenge.challengerTime, challenge.increment)
                : formatTimeControl(challenge.time, challenge.increment)}{" "}
              <span className="capitalize text-muted-foreground">({challenge.type})</span>
            </dd>
          </div>

          <div className="space-y-0.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Trophy className="size-3.5" aria-hidden="true" />
              Mode
            </dt>
            <dd className="font-medium text-foreground">
              {challenge.rated ? "Rated" : "Casual"} · {formatLabel(challenge)}
            </dd>
          </div>

          <div className="space-y-0.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Swords className="size-3.5" aria-hidden="true" />
              {isCreator ? "Your color" : "You play as"}
            </dt>
            <dd className="font-medium capitalize text-foreground">
              {isCreator ? challenge.challengerColor : colorForAcceptor(challenge.challengerColor)}
            </dd>
          </div>

          {challenge.opening && (
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <BookOpen className="size-3.5" aria-hidden="true" />
                Opening
              </dt>
              <dd className="truncate font-medium text-foreground" title={challenge.opening.name}>
                {challenge.opening.name}
              </dd>
            </div>
          )}
        </dl>

        {isCreator ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Link2 className="size-4 text-primary" aria-hidden="true" />
              Waiting for someone to accept this link…
            </p>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={fullUrl}
                aria-label="Challenge link URL"
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
              <Button type="button" variant="secondary" onClick={() => void copyLink()}>
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              {canNativeShare && (
                <Button type="button" variant="outline" size="icon" onClick={() => void shareLink()} aria-label="Share challenge link">
                  <Share2 className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate(challenge.token)}
            >
              <X className="size-4" aria-hidden="true" />
              Cancel challenge link
            </Button>
          </div>
        ) : signedIn ? (
          <div className="space-y-2.5">
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={acceptMutation.isPending || challenge.challenger.inGame}
              onClick={() => acceptMutation.mutate(challenge.token)}
            >
              <Swords className="size-4" aria-hidden="true" />
              {acceptMutation.isPending ? "Starting game…" : "Accept challenge"}
            </Button>
            {challenge.challenger.inGame && (
              <p className="text-center text-xs text-muted-foreground">
                {challenge.challenger.username} is currently playing another game. Try again once they finish.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <Button asChild size="lg" className="w-full">
              <Link to={signUpHref}>Create free account to play</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full">
              <Link to={signInHref}>Sign in to accept</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  if (signedIn) {
    return <PageContainer>{content}</PageContainer>;
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
        <Link
          to={ROUTES.LANDING}
          aria-label="Gambitio home"
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        >
          <BrandLogo markClassName="size-7" textClassName="text-xl" />
        </Link>
        <nav aria-label="Account" className="flex items-center gap-1.5">
          <Button asChild size="sm" variant="ghost">
            <Link to={signInHref}>Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link to={signUpHref}>Play free</Link>
          </Button>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        {content}
      </main>
    </div>
  );
};

export default OpenChallenge;
