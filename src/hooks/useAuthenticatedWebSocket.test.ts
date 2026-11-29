import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "./testing/mountHook";
import { useAuthenticatedWebSocket } from "./useAuthenticatedWebSocket";

const clerk = vi.hoisted(() => ({ getToken: vi.fn<() => Promise<string | null>>() }));

vi.mock("@clerk/clerk-react", () => ({
  useAuth: () => ({ getToken: clerk.getToken, isSignedIn: true }),
}));

const URL = "wss://example.test/api/ws/game/7";
const socket = () => mountHook(() => useAuthenticatedWebSocket(URL), undefined);

beforeEach(() => {
  vi.useFakeTimers();
  clerk.getToken.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useAuthenticatedWebSocket", () => {
  it("puts the token in the protocols, asking again while there is none", async () => {
    clerk.getToken.mockResolvedValueOnce(null).mockResolvedValueOnce("token-1");
    const hook = socket();
    const url = hook.result.current.getUrl!();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(url).resolves.toBe(URL);
    expect(clerk.getToken).toHaveBeenCalledTimes(2);
    expect(hook.result.current.protocols).toEqual(["gambitio", "auth.token-1"]);
    hook.unmount();
  });

  it("stops asking for a token once the page holding the socket is gone", async () => {
    clerk.getToken.mockResolvedValue(null);
    const hook = socket();
    const url = hook.result.current.getUrl!();
    await vi.advanceTimersByTimeAsync(0);
    expect(clerk.getToken).toHaveBeenCalledTimes(1);

    hook.unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(url).resolves.toBe(URL);
    expect(clerk.getToken).toHaveBeenCalledTimes(1);
  });
});
