import { act, createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mountHook } from "@/hooks/testing/mountHook";
import { QKEY_CHALLENGES } from "@/constants/queryKeys";
import type { Challenge } from "../types/websocket-messages";

vi.mock("@/services/challenges", () => ({ getSentChallenge: async () => null }));
vi.mock("sonner", () => ({ toast: { dismiss: () => {}, error: () => {}, info: () => {} } }));

import { useManageChallenge } from "./useManageChallenge";

// The query cache notifies on a timer, also after a test's last line
vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });

const challenge = (challengerId: number): Challenge => ({
  id: challengerId,
  challengerId,
  username: `user${challengerId}`,
  avatarUrl: null,
  color: "white",
  time: 180,
  increment: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
  version: 1,
});
const settle = () => act(async () => {});

describe("useManageChallenge: declining while the list is being fetched", () => {
  it("doesn't let the list's answer put the challenge back", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = (children: ReactNode) => createElement(QueryClientProvider, { client: queryClient }, children);
    const sendMessage = vi.fn();
    const hook = mountHook(() => useManageChallenge(sendMessage, 1), undefined, wrapper);
    const shown = () => queryClient.getQueryData<Challenge[]>([QKEY_CHALLENGES])?.map((c) => c.challengerId);

    queryClient.setQueryData<Challenge[]>([QKEY_CHALLENGES], [challenge(10), challenge(11)]);
    // The list is asked for again (another challenge came in); the server
    // reads it before the decline below reaches it
    let answer!: (list: Challenge[]) => void;
    const fetching = queryClient
      .fetchQuery({
        queryKey: [QKEY_CHALLENGES],
        queryFn: () => new Promise<Challenge[]>((resolve) => (answer = resolve)),
      })
      .catch(() => {});
    await settle();

    act(() => hook.result.current.handleDecline(10));
    expect(shown()).toEqual([11]);
    answer([challenge(10), challenge(11)]);
    await fetching;
    await settle();
    expect(shown()).toEqual([11]);
    expect(sendMessage).toHaveBeenCalledOnce();
    hook.unmount();
  });
});
