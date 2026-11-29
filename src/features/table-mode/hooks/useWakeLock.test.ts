import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/hooks/testing/mountHook";
import { useWakeLock } from "./useWakeLock";

const lock = () => ({ release: vi.fn().mockResolvedValue(undefined) });
type Lock = ReturnType<typeof lock>;

/** A browser with the Screen Wake Lock API: each request is answered by hand */
const setUpBrowser = () => {
  const answers: ((granted: Lock) => void)[] = [];
  const listeners = new Set<() => void>();
  vi.stubGlobal("navigator", {
    wakeLock: { request: () => new Promise<Lock>((resolve) => answers.push(resolve)) },
  });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  });
  return {
    answers,
    /** The page was hidden and is shown again */
    shownAgain: () => listeners.forEach((listener) => listener()),
  };
};
const settle = () => act(async () => {});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useWakeLock", () => {
  it("lets every lock go when two requests overlap", async () => {
    const { answers, shownAgain } = setUpBrowser();
    const hook = mountHook(useWakeLock, true);
    shownAgain();
    expect(answers).toHaveLength(2);

    const first = lock();
    const second = lock();
    answers[0]!(first);
    answers[1]!(second);
    await settle();
    // One lock is enough while the game is on
    expect(first.release).toHaveBeenCalledOnce();
    expect(second.release).not.toHaveBeenCalled();

    hook.unmount();
    expect(second.release).toHaveBeenCalledOnce();
  });

  it("lets go of a lock granted after the game was over", async () => {
    const { answers } = setUpBrowser();
    const hook = mountHook<boolean, void>(useWakeLock, true);
    hook.rerender(false);
    const late = lock();
    answers[0]!(late);
    await settle();
    expect(late.release).toHaveBeenCalledOnce();
    hook.unmount();
  });

  it("asks for nothing while not active", () => {
    const { answers } = setUpBrowser();
    const hook = mountHook(useWakeLock, false);
    expect(answers).toHaveLength(0);
    hook.unmount();
  });
});
