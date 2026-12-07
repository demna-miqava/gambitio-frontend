import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/hooks/testing/mountHook";
import { NOTIFICATIONS_CLIENT_VERSION, NOTIFICATIONS_HIDDEN_CLOSE_MS } from "@/constants/websocket";
import { useNotificationWebSocket } from "./useNotificationWebSocket";

/** What the hook last asked react-use-websocket for, and the options it passed */
const socket = vi.hoisted(() => ({
  connect: undefined as boolean | undefined,
  onOpen: undefined as (() => void) | undefined,
  url: undefined as string | null | undefined,
}));
const invalidateQueries = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("react-use-websocket", () => ({
  ReadyState: { UNINSTANTIATED: -1, CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
  default: (_url: unknown, options: { onOpen: () => void }, connect: boolean) => {
    socket.connect = connect;
    socket.onOpen = options.onOpen;
    return { sendMessage: () => {}, readyState: connect ? 1 : 3 };
  },
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries }) }));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 7, isAuthenticated: true, hasProfile: true }) }));
vi.mock("@/hooks/useAuthenticatedWebSocket", () => ({
  useAuthenticatedWebSocket: (baseUrl: string | null) => {
    socket.url = baseUrl;
    return { getUrl: async () => baseUrl ?? "", protocols: [] };
  },
  useSocketReauth: () => {},
}));
vi.mock("@/constants/apiConfig", () => ({ WS_BASE_URL: "wss://example.test/api/ws" }));

/** The page's document, as far as the hook uses it */
const page = {
  visibilityState: "visible" as "visible" | "hidden",
  listeners: new Set<() => void>(),
  addEventListener: (type: string, listener: () => void) => {
    if (type === "visibilitychange") page.listeners.add(listener);
  },
  removeEventListener: (_type: string, listener: () => void) => {
    page.listeners.delete(listener);
  },
};
const show = (visibilityState: "visible" | "hidden") =>
  act(() => {
    page.visibilityState = visibilityState;
    for (const listener of [...page.listeners]) listener();
  });
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", page);
  page.visibilityState = "visible";
  page.listeners.clear();
  socket.connect = undefined;
  invalidateQueries.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useNotificationWebSocket", () => {
  it("names its build in the socket's address, which the Worker checks", () => {
    const hook = mountHook(useNotificationWebSocket, {});
    expect(socket.url).toBe(`wss://example.test/api/ws/notifications?v=${NOTIFICATIONS_CLIENT_VERSION}`);
    hook.unmount();
  });
});

describe("useNotificationWebSocket in a hidden tab", () => {
  it("lets go of the socket once the tab has been hidden for long, and connects again when shown", () => {
    const hook = mountHook(useNotificationWebSocket, {});
    expect(socket.connect).toBe(true);

    show("hidden");
    pass(NOTIFICATIONS_HIDDEN_CLOSE_MS - 1);
    expect(socket.connect).toBe(true);
    pass(1);
    expect(socket.connect).toBe(false);

    show("visible");
    expect(socket.connect).toBe(true);
    hook.unmount();
  });

  it("keeps the socket of a tab that was shown again in time", () => {
    const hook = mountHook(useNotificationWebSocket, {});
    show("hidden");
    pass(NOTIFICATIONS_HIDDEN_CLOSE_MS - 1);
    show("visible");
    show("hidden");
    pass(NOTIFICATIONS_HIDDEN_CLOSE_MS - 1);
    expect(socket.connect).toBe(true);
    hook.unmount();
  });

  it("holds the socket open while asked to, and lets go when that ends", () => {
    const hook = mountHook(useNotificationWebSocket, { keepOpen: true });
    show("hidden");
    pass(NOTIFICATIONS_HIDDEN_CLOSE_MS * 2);
    expect(socket.connect).toBe(true);

    hook.rerender({ keepOpen: false });
    expect(socket.connect).toBe(false);
    hook.unmount();
  });

  it("refreshes the lists at once when the tab comes back, with no crowd to spread out from", () => {
    const hook = mountHook(useNotificationWebSocket, {});
    act(() => socket.onOpen!());
    invalidateQueries.mockClear();

    show("hidden");
    pass(NOTIFICATIONS_HIDDEN_CLOSE_MS);
    show("visible");
    act(() => socket.onOpen!());
    expect(invalidateQueries).toHaveBeenCalledTimes(1);

    // A reconnect the tab didn't choose (a redeploy) still waits its turn
    invalidateQueries.mockClear();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    act(() => socket.onOpen!());
    expect(invalidateQueries).not.toHaveBeenCalled();
    pass(3_000);
    expect(invalidateQueries).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
    hook.unmount();
  });
});
