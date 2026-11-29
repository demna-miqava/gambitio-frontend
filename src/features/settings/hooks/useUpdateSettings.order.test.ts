import { act, createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mountHook } from "@/hooks/testing/mountHook";
import { QKEY_USER_SETTINGS } from "@/constants/queryKeys";
import type { Settings } from "../types";

const api = vi.hoisted(() => ({ updateSettings: vi.fn(), getSettings: vi.fn() }));
vi.mock("@/services/settings", () => api);
vi.mock("sonner", () => ({ toast: { error: () => {} } }));

import { useUpdateSettings } from "./useUpdateSettings";

// The query cache notifies on a timer, also after a test's last line
vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });

type Response = { data: Settings };
const saved = { soundsEnabled: true, premovesEnabled: true } as Settings;

const deferred = () => {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((r) => (resolve = r));
  return { promise, resolve };
};
const settle = () => act(async () => {});

const mount = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData<Response>([QKEY_USER_SETTINGS], { data: saved });
  const wrapper = (children: ReactNode) => createElement(QueryClientProvider, { client: queryClient }, children);
  const hook = mountHook(() => useUpdateSettings(), undefined, wrapper);
  const shown = () => queryClient.getQueryData<Response>([QKEY_USER_SETTINGS])!.data;
  return { hook, shown };
};

beforeEach(() => {
  api.updateSettings.mockReset();
});

describe("useUpdateSettings with two changes in a row", () => {
  it("shows both at once but saves them one after the other", async () => {
    const first = deferred();
    const second = deferred();
    api.updateSettings.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { hook, shown } = mount();

    act(() => hook.result.current.mutate({ soundsEnabled: false }));
    act(() => hook.result.current.mutate({ premovesEnabled: false }));
    await settle();
    expect(shown()).toMatchObject({ soundsEnabled: false, premovesEnabled: false });
    // The second request isn't sent while the first is on its way
    expect(api.updateSettings).toHaveBeenCalledTimes(1);
    expect(api.updateSettings).toHaveBeenLastCalledWith({ soundsEnabled: false });

    // The first answer is the server before the second change: not shown
    first.resolve({ data: { ...saved, soundsEnabled: false } });
    await settle();
    expect(api.updateSettings).toHaveBeenCalledTimes(2);
    expect(api.updateSettings).toHaveBeenLastCalledWith({ premovesEnabled: false });
    expect(shown()).toMatchObject({ soundsEnabled: false, premovesEnabled: false });

    second.resolve({ data: { ...saved, soundsEnabled: false, premovesEnabled: false } });
    await settle();
    expect(shown()).toMatchObject({ soundsEnabled: false, premovesEnabled: false });
    hook.unmount();
  });

  it("ends on the last value of a switch flipped twice", async () => {
    const first = deferred();
    const second = deferred();
    api.updateSettings.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { hook, shown } = mount();

    act(() => hook.result.current.mutate({ soundsEnabled: false }));
    act(() => hook.result.current.mutate({ soundsEnabled: true }));
    await settle();
    // On, then off, could reach the server as off, then on: only one is ever on its way
    expect(api.updateSettings.mock.calls).toEqual([[{ soundsEnabled: false }]]);
    first.resolve({ data: { ...saved, soundsEnabled: false } });
    await settle();
    expect(api.updateSettings.mock.calls).toEqual([[{ soundsEnabled: false }], [{ soundsEnabled: true }]]);
    second.resolve({ data: saved });
    await settle();
    expect(shown().soundsEnabled).toBe(true);
    hook.unmount();
  });
});
