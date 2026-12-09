import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileStatusResponse } from "@/services/user";
import { syncCachedProfileStatus, readCachedProfileStatus } from "@/utils/profileStatusCache";
import { clearUserStorage, setStorageAccount } from "@/utils/userStorage";
import { mountHook } from "./testing/mountHook";
import { useUser } from "./useUser";

const clerkState = vi.hoisted(() => ({
  isLoaded: true,
  isSignedIn: true,
  user: { id: "user_1", username: "clerkname", fullName: "Clerk Name", imageUrl: "" } as
    | { id: string; username?: string; fullName?: string; imageUrl?: string }
    | null,
}));

const getProfileStatus = vi.hoisted(() => vi.fn<() => Promise<ProfileStatusResponse>>());

vi.mock("@clerk/clerk-react", () => ({
  useUser: () => clerkState,
}));

vi.mock("@/services/user", () => ({
  getProfileStatus,
}));

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

const makeStatus = (blitzRating: number): ProfileStatusResponse => ({
  hasProfile: true,
  user: {
    id: 7,
    username: "tal",
    email: "tal@example.com",
    skill: "advanced",
    avatarUrl: null,
    friendCount: 1,
    blitzRating,
    bulletRating: 1600,
    rapidRating: 1700,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
});

const mountUseUser = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = (children: ReactNode) =>
    createElement(QueryClientProvider, { client }, children);
  const hook = mountHook(() => useUser(), undefined, wrapper);
  return { ...hook, client };
};

const flush = async () => {
  await act(() => vi.advanceTimersByTimeAsync(1));
};

describe("useUser", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    vi.useFakeTimers();
    storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    clerkState.isLoaded = true;
    clerkState.isSignedIn = true;
    clerkState.user = { id: "user_1", username: "clerkname", fullName: "Clerk Name", imageUrl: "" };
    getProfileStatus.mockReset();
    // As ClerkProviderWithRoutes does for the signed-in account
    setStorageAccount("user_1");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setStorageAccount(null);
  });

  it("renders immediately from cached profile status and refreshes in the background", async () => {
    syncCachedProfileStatus("user_1", makeStatus(1500));

    let resolveFetch!: (value: ProfileStatusResponse) => void;
    getProfileStatus.mockReturnValue(
      new Promise<ProfileStatusResponse>((resolve) => {
        resolveFetch = resolve;
      })
    );

    const hook = mountUseUser();
    expect(hook.result.current.isPending).toBe(false);
    expect(hook.result.current.hasProfile).toBe(true);
    expect(hook.result.current.blitzRating).toBe(1500);
    expect(getProfileStatus).toHaveBeenCalledTimes(1);

    resolveFetch(makeStatus(1525));
    await flush();

    expect(hook.result.current.blitzRating).toBe(1525);
    expect(readCachedProfileStatus("user_1")?.user?.blitzRating).toBe(1525);
    hook.unmount();
  });

  it("waits for GET /users/status when no profile is cached yet", async () => {
    let resolveFetch!: (value: ProfileStatusResponse) => void;
    getProfileStatus.mockReturnValue(
      new Promise<ProfileStatusResponse>((resolve) => {
        resolveFetch = resolve;
      })
    );

    const hook = mountUseUser();
    expect(hook.result.current.isPending).toBe(true);

    resolveFetch(makeStatus(1600));
    await flush();

    expect(hook.result.current.isPending).toBe(false);
    expect(hook.result.current.hasProfile).toBe(true);
    expect(readCachedProfileStatus("user_1")?.user?.blitzRating).toBe(1600);
    hook.unmount();
  });

  it("clears the cache if the background refresh reports no profile", async () => {
    syncCachedProfileStatus("user_1", makeStatus(1500));
    getProfileStatus.mockResolvedValue({ hasProfile: false, user: null });

    const hook = mountUseUser();
    expect(hook.result.current.hasProfile).toBe(true);

    await flush();

    expect(hook.result.current.hasProfile).toBe(false);
    expect(readCachedProfileStatus("user_1")).toBeUndefined();
    hook.unmount();
  });

  it("doesn't put the profile back when its status arrives after signing out", async () => {
    syncCachedProfileStatus("user_1", makeStatus(1500));
    let resolveFetch!: (value: ProfileStatusResponse) => void;
    getProfileStatus.mockReturnValue(
      new Promise<ProfileStatusResponse>((resolve) => {
        resolveFetch = resolve;
      })
    );
    const hook = mountUseUser();
    expect(getProfileStatus).toHaveBeenCalledTimes(1);

    // Sign out while the request is on its way (useLogout, ClerkProviderWithRoutes)
    clerkState.isSignedIn = false;
    clerkState.user = null;
    setStorageAccount(null);
    hook.rerender(undefined);
    clearUserStorage("user_1");

    resolveFetch(makeStatus(1525));
    await flush();

    expect(readCachedProfileStatus("user_1")).toBeUndefined();
    expect(storage.length).toBe(0);
    hook.unmount();
  });
});
