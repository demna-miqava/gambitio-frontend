import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QKEY_COORDINATE_SCORES } from "@/constants/queryKeys";
import { getCoordinateScores, recordCoordinateRun } from "@/services/coordinates";
import { useUser } from "@/hooks/useUser";
import { readGuestScores, recordGuestRun } from "../utils/guestScores";
import type { CoordinateRunResult, CoordinateScores } from "../types";

/**
 * Where the scores live: on the account, or for a visitor (the trainer is
 * open without one) in this browser, under a key of its own so an account's
 * scores and a visitor's never mix.
 */
const useScoreStore = () => {
  const { isAuthenticated } = useUser();
  return isAuthenticated
    ? { key: [QKEY_COORDINATE_SCORES], read: getCoordinateScores, record: recordCoordinateRun }
    : {
        key: [QKEY_COORDINATE_SCORES, "guest"],
        read: async () => readGuestScores(),
        record: async (run: CoordinateRunResult) => recordGuestRun(run),
      };
};

/** The player's bests and latest runs (GET /coordinates/scores; a visitor's are read from this browser). */
export const useCoordinateScores = () => {
  const { key, read } = useScoreStore();
  return useQuery({
    queryKey: key,
    queryFn: read,
    staleTime: 60_000,
  });
};

/** Saves a finished run and puts it, and the best, into the cached scores. */
export const useRecordCoordinateRun = () => {
  const queryClient = useQueryClient();
  const { key, record } = useScoreStore();
  return useMutation({
    mutationFn: (run: CoordinateRunResult) => record(run),
    onSuccess: ({ run, best }) => {
      queryClient.setQueryData<CoordinateScores>(key, (old) =>
        old
          ? {
              bests: [
                ...old.bests.filter(
                  (b) => !(b.mode === best.mode && b.seconds === best.seconds && b.perspective === best.perspective)
                ),
                best,
              ],
              recent: [run, ...old.recent.filter((r) => r.id !== run.id)],
            }
          : old
      );
    },
  });
};
