import { act, createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mountHook } from "@/hooks/testing/mountHook";

const api = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn() }));
vi.mock("@/services/settings", () => api);
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));
vi.mock("@/context/ThemeContext", () => ({ useTheme: () => ({ palette: "classic", setPalette: () => {} }) }));
vi.mock("sonner", () => ({ toast: { error: () => {} } }));

import { SettingsProvider, useSettings } from "./SettingsContext";

// The query cache notifies on a timer, also after a test's last line
vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));

describe("SettingsProvider when the settings can't be loaded", () => {
  it("says so, and loads them on a retry", async () => {
    api.getSettings.mockRejectedValueOnce(new Error("offline"));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = (children: ReactNode) =>
      createElement(QueryClientProvider, { client: queryClient }, createElement(SettingsProvider, null, children));
    const hook = mountHook(() => useSettings(), undefined, wrapper);
    // Still loading: not a failure yet
    expect(hook.result.current.loadFailed).toBe(false);
    await settle();
    expect(hook.result.current.settings).toBeUndefined();
    expect(hook.result.current.loadFailed).toBe(true);

    api.getSettings.mockResolvedValue({ data: { soundsEnabled: true } });
    act(() => hook.result.current.retryLoad());
    await settle();
    expect(hook.result.current.loadFailed).toBe(false);
    expect(hook.result.current.settings).toEqual({ soundsEnabled: true });
    hook.unmount();
  });
});
