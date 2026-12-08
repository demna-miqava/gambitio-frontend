import {
  COORDINATE_SECONDS,
  type CoordinateBest,
  type CoordinateRun,
  type CoordinateRunResult,
  type CoordinateScores,
  type CoordinateSeconds,
  type RecordedCoordinateRun,
} from "../types";

/**
 * A visitor's scores (the trainer is open without an account): kept in this
 * browser, in the shape the server answers with for an account, so the page
 * shows them the same way. They are not moved to an account created later.
 */

const STORAGE_KEY = "gambitio:guest:coordinate-scores";
/** Enough for the latest runs of every combination of options */
const RECENT_LIMIT = 48;

const EMPTY: CoordinateScores = { bests: [], recent: [] };

const isCombination = (value: Partial<CoordinateBest>) =>
  value.mode === "find" &&
  COORDINATE_SECONDS.includes(value.seconds as CoordinateSeconds) &&
  (value.perspective === "white" || value.perspective === "black");

const isBest = (value: unknown): value is CoordinateBest => {
  const best = value as Partial<CoordinateBest> | null;
  return (
    !!best && isCombination(best) && Number.isFinite(best.best) && typeof best.achievedAt === "string"
  );
};

const isRun = (value: unknown): value is CoordinateRun => {
  const run = value as Partial<CoordinateRun> | null;
  return (
    !!run &&
    isCombination(run) &&
    typeof run.id === "string" &&
    typeof run.withPieces === "boolean" &&
    Number.isFinite(run.score) &&
    Number.isFinite(run.misses) &&
    typeof run.createdAt === "string"
  );
};

/** What storage holds, without anything that isn't a score (it is the visitor's to edit) */
export const parseGuestScores = (stored: string | null): CoordinateScores => {
  if (!stored) return EMPTY;
  try {
    const value = JSON.parse(stored) as Partial<Record<keyof CoordinateScores, unknown>> | null;
    return {
      bests: Array.isArray(value?.bests) ? value.bests.filter(isBest) : [],
      recent: Array.isArray(value?.recent) ? value.recent.filter(isRun).slice(0, RECENT_LIMIT) : [],
    };
  } catch {
    return EMPTY;
  }
};

/** `scores` with a finished run added, and what the server would answer for it */
export const withGuestRun = (
  scores: CoordinateScores,
  result: CoordinateRunResult,
  at: Date,
  id: string
): { scores: CoordinateScores; recorded: RecordedCoordinateRun } => {
  const same = (b: CoordinateBest) =>
    b.mode === result.mode && b.seconds === result.seconds && b.perspective === result.perspective;
  const previous = scores.bests.find(same);
  const createdAt = at.toISOString();
  const run: CoordinateRun = { ...result, id, createdAt };
  const best: CoordinateBest =
    previous && previous.best >= result.score
      ? previous
      : {
          mode: result.mode,
          seconds: result.seconds,
          perspective: result.perspective,
          best: result.score,
          achievedAt: createdAt,
        };
  return {
    scores: {
      bests: [...scores.bests.filter((b) => !same(b)), best],
      recent: [run, ...scores.recent].slice(0, RECENT_LIMIT),
    },
    recorded: { run, best, previousBest: previous?.best ?? null },
  };
};

// With storage blocked or full the trainer works the same, it just doesn't remember
export const readGuestScores = (): CoordinateScores => {
  try {
    return parseGuestScores(localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY;
  }
};

export const recordGuestRun = (result: CoordinateRunResult): RecordedCoordinateRun => {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const { scores, recorded } = withGuestRun(readGuestScores(), result, new Date(), id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
  } catch {
    // Not remembered; the answer still says how the run compares
  }
  return recorded;
};
