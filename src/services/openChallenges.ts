import { apiRequest } from ".";
import type { TimeControlType } from "@/types";
import type { BestOf } from "@/features/notifications/types/websocket-messages";
import type { OpeningSummary } from "@/features/openings/startingOpenings";

export type OpenChallengeColor = "white" | "black" | "random";

export interface OpenChallenge {
  token: string;
  createdAt: string;
  expiresAt: string;
  time: number;
  increment: number;
  type: TimeControlType;
  challengerTime: number | null;
  challengedTime: number | null;
  challengerColor: OpenChallengeColor;
  bestOf: BestOf;
  rated: boolean;
  opening: OpeningSummary | null;
  matchMinutes: number | null;
  challenger: {
    id: number;
    username: string;
    avatarUrl: string | null;
    rating: number;
    provisional: boolean;
    online: boolean;
    inGame: boolean;
  };
}

export interface CreateOpenChallengePayload {
  time: number;
  increment: number;
  ownTime?: number;
  opponentTime?: number;
  color: OpenChallengeColor;
  bestOf?: BestOf;
  rated?: boolean;
  openingId?: string | null;
  matchMinutes?: number | null;
}

export const createOpenChallenge = async (payload: CreateOpenChallengePayload): Promise<OpenChallenge> =>
  (await apiRequest<{ challenge: OpenChallenge }>("post", "/challenges/open", { data: payload })).challenge;

export const getMyOpenChallenge = async (): Promise<OpenChallenge | null> =>
  (await apiRequest<{ challenge: OpenChallenge | null }>("get", "/challenges/open/mine")).challenge;

export const getOpenChallengeByToken = async (token: string): Promise<OpenChallenge> =>
  (await apiRequest<{ challenge: OpenChallenge }>("get", `/challenges/open/${encodeURIComponent(token)}`)).challenge;

export const cancelOpenChallenge = async (token: string): Promise<void> => {
  await apiRequest<void>("delete", `/challenges/open/${encodeURIComponent(token)}`);
};

export const acceptOpenChallenge = async (token: string): Promise<{ gameId: number }> =>
  apiRequest<{ gameId: number }>("post", `/challenges/open/${encodeURIComponent(token)}/accept`);
