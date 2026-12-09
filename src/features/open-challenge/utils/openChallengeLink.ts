import { getChallengeRoute } from "@/constants/routes";
import { isMirrorMatch, timedMatchLabel } from "@/features/series/utils/seriesFormat";
import type { OpenChallenge } from "@/services/openChallenges";
import { formatTimeControl, formatTimeOdds } from "@/utils/timeControl";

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
