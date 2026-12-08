import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { QKEY_ACTIVE_GAME, QKEY_MY_OPEN_CHALLENGE, QKEY_OPEN_CHALLENGE } from "@/constants/queryKeys";
import { getGameRoute } from "@/constants/routes";
import { useUser } from "@/hooks/useUser";
import { apiErrorMessage } from "@/features/study/utils/studyState";
import {
  acceptOpenChallenge,
  cancelOpenChallenge,
  createOpenChallenge,
  getMyOpenChallenge,
  getOpenChallengeByToken,
  type CreateOpenChallengePayload,
  type OpenChallenge,
} from "@/services/openChallenges";
import { parseShareToken } from "@/features/shared-game";

export const useMyOpenChallenge = () => {
  const { isAuthenticated, hasProfile } = useUser();
  return useQuery<OpenChallenge | null>({
    queryKey: [QKEY_MY_OPEN_CHALLENGE],
    queryFn: getMyOpenChallenge,
    enabled: isAuthenticated && hasProfile,
    staleTime: 30_000,
  });
};

export const useOpenChallengeByToken = (rawToken: string | undefined) => {
  const token = parseShareToken(rawToken);
  return useQuery<OpenChallenge>({
    queryKey: [QKEY_OPEN_CHALLENGE, token],
    queryFn: () => getOpenChallengeByToken(token!),
    enabled: token !== null,
    retry: (count, error) => {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404) return false;
      return count < 1;
    },
    staleTime: 10_000,
  });
};

export const useCreateOpenChallenge = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateOpenChallengePayload) => createOpenChallenge(payload),
    onSuccess: (challenge) => {
      queryClient.setQueryData([QKEY_MY_OPEN_CHALLENGE], challenge);
      queryClient.setQueryData([QKEY_OPEN_CHALLENGE, challenge.token], challenge);
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, "Couldn't create the challenge link. Try again."));
    },
  });
};

export const useCancelOpenChallenge = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => cancelOpenChallenge(token),
    onSuccess: (_, token) => {
      queryClient.setQueryData([QKEY_MY_OPEN_CHALLENGE], null);
      queryClient.removeQueries({ queryKey: [QKEY_OPEN_CHALLENGE, token] });
      toast.info("Challenge link cancelled");
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, "Couldn't cancel the challenge link."));
    },
  });
};

export const useAcceptOpenChallenge = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (token: string) => acceptOpenChallenge(token),
    onSuccess: ({ gameId }, token) => {
      queryClient.setQueryData([QKEY_ACTIVE_GAME], { gameId });
      queryClient.removeQueries({ queryKey: [QKEY_OPEN_CHALLENGE, token] });
      queryClient.setQueryData([QKEY_MY_OPEN_CHALLENGE], null);
      navigate(getGameRoute(gameId), { replace: true });
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, "Couldn't accept this challenge."));
    },
  });
};
