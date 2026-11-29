import { act, createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mountHook } from "@/hooks/testing/mountHook";

const api = vi.hoisted(() => ({ checkUsernameAvailability: vi.fn(), syncProfile: vi.fn() }));
vi.mock("@/services/user", () => api);
vi.mock("@clerk/clerk-react", () => ({ useAuth: () => ({ userId: "user_1" }) }));
vi.mock("react-router-dom", () => ({
  useNavigate: () => () => {},
  useSearchParams: () => [new URLSearchParams()],
}));
vi.mock("sonner", () => ({ toast: { success: () => {}, error: () => {} } }));

import { useProfileSetup } from "./useProfileSetup";

const mount = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = (children: ReactNode) => createElement(QueryClientProvider, { client: queryClient }, children);
  return mountHook(() => useProfileSetup(), undefined, wrapper);
};
const type = (hook: ReturnType<typeof mount>, username: string) =>
  act(() => hook.result.current.form.setValue("username", username));
/** The pause after typing passes, and the check answers */
const pause = async () => {
  await act(() => vi.advanceTimersByTimeAsync(500));
  // The query cache tells the hook on a timer of its own
  await act(() => vi.advanceTimersByTimeAsync(1));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
  api.checkUsernameAvailability.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useProfileSetup username step", () => {
  it("goes on with a name the server said is free", async () => {
    api.checkUsernameAvailability.mockResolvedValue({ available: true });
    const hook = mount();
    type(hook, "alice");
    await pause();
    expect(api.checkUsernameAvailability).toHaveBeenCalledWith("alice");
    expect(hook.result.current.canProceedToSkill).toBe(true);
    hook.unmount();
  });

  it("doesn't go on with a changed name on the previous name's answer", async () => {
    api.checkUsernameAvailability.mockResolvedValueOnce({ available: true });
    const hook = mount();
    type(hook, "alice");
    await pause();

    // Not asked about yet: the pause after typing is still running
    type(hook, "alice2");
    expect(api.checkUsernameAvailability).toHaveBeenCalledTimes(1);
    expect(hook.result.current.canProceedToSkill).toBe(false);
    expect(hook.result.current.isCheckingUsername).toBe(true);
    act(() => hook.result.current.goToSkillStep());
    expect(hook.result.current.step).toBe("username");

    api.checkUsernameAvailability.mockResolvedValueOnce({ available: false });
    await pause();
    expect(api.checkUsernameAvailability).toHaveBeenLastCalledWith("alice2");
    expect(hook.result.current.isCheckingUsername).toBe(false);
    expect(hook.result.current.canProceedToSkill).toBe(false);
    hook.unmount();
  });
});
