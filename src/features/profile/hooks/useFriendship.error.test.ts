import { act, createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mountHook } from "@/hooks/testing/mountHook";

const api = vi.hoisted(() => ({ getUserFriends: vi.fn(), getPendingFriendRequests: vi.fn() }));
vi.mock("@/services/user", () => ({ getUserFriends: api.getUserFriends }));
vi.mock("@/services/friends", () => ({ getPendingFriendRequests: api.getPendingFriendRequests }));
// The viewer is player 1
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));

import { useFriendship } from "./useFriendship";

// The query cache notifies on a timer, also after a test's last line
vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });

const bob = { id: 2, username: "bob" };
const friends = (...ids: number[]) => ({
  data: ids.map((id) => ({ id, username: `user${id}` })),
  pagination: { total: ids.length, totalPages: 1 },
});
const noRequests = { incoming: [], outgoing: [] };

const mount = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = (children: ReactNode) => createElement(QueryClientProvider, { client: queryClient }, children);
  return mountHook(useFriendship, bob, wrapper);
};
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));

beforeEach(() => {
  api.getUserFriends.mockReset();
  api.getPendingFriendRequests.mockReset();
});

describe("useFriendship", () => {
  it("is a stranger only when both lists loaded and neither has them", async () => {
    api.getUserFriends.mockResolvedValue(friends());
    api.getPendingFriendRequests.mockResolvedValue(noRequests);
    const hook = mount();
    expect(hook.result.current.kind).toBe("loading");
    await settle();
    expect(hook.result.current.kind).toBe("none");
    hook.unmount();
  });

  it("doesn't call a friend a stranger when the friend list couldn't be loaded", async () => {
    api.getUserFriends.mockRejectedValueOnce(new Error("offline"));
    api.getPendingFriendRequests.mockResolvedValue(noRequests);
    const hook = mount();
    await settle();
    const failed = hook.result.current;
    expect(failed.kind).toBe("error");

    // Retry asks for what failed only, and then they are the friend they were
    api.getUserFriends.mockResolvedValue(friends(2));
    if (failed.kind === "error") act(() => failed.retry());
    await settle();
    expect(hook.result.current.kind).toBe("friends");
    expect(api.getPendingFriendRequests).toHaveBeenCalledOnce();
    hook.unmount();
  });

  it("doesn't offer Add friend when the requests couldn't be loaded", async () => {
    api.getUserFriends.mockResolvedValue(friends());
    api.getPendingFriendRequests.mockRejectedValue(new Error("offline"));
    const hook = mount();
    await settle();
    expect(hook.result.current.kind).toBe("error");
    hook.unmount();
  });
});
