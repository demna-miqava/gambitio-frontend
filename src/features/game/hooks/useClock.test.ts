import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/hooks/testing/mountHook";
import { formatClock } from "../utils/time-formatter";
import { useClock } from "./useClock";

type ClockProps = Parameters<typeof useClock>[0];

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

// What the clock face shows: the hook re-renders only when that changes
const useShownClock = (props: ClockProps) => formatClock(useClock(props).time);

const running = (props: Partial<ClockProps> = {}) =>
  mountHook(useShownClock, { startingTime: 180, isActive: true, serverTimeLeft: 180_000, serverSync: 0, ...props });

describe("useClock", () => {
  it("counts down while it runs, and stops when it doesn't", () => {
    const clock = running();
    act(() => vi.advanceTimersByTime(10_000));
    expect(clock.result.current).toBe("2:50");

    clock.rerender({ startingTime: 180, isActive: false, serverTimeLeft: 180_000, serverSync: 0 });
    act(() => vi.advanceTimersByTime(10_000));
    expect(clock.result.current).toBe("2:50");
    clock.unmount();
  });

  it("goes back to the server's time when the server sends the same time again", () => {
    // 3+2: two seconds spent on a move, two seconds of increment
    const clock = running();
    act(() => vi.advanceTimersByTime(2_000));
    expect(clock.result.current).toBe("2:58");

    clock.rerender({ startingTime: 180, isActive: false, serverTimeLeft: 180_000, serverSync: 1 });
    expect(clock.result.current).toBe("3:00");
    clock.unmount();
  });

  it("keeps counting from its own time when nothing new came from the server", () => {
    const clock = running();
    act(() => vi.advanceTimersByTime(2_000));
    clock.rerender({ startingTime: 180, isActive: false, serverTimeLeft: 180_000, serverSync: 0 });
    expect(clock.result.current).toBe("2:58");
    clock.unmount();
  });

  it("reports the next zero after the server gave the same time back", () => {
    const onTimeout = vi.fn();
    const props = { startingTime: 60, isActive: true, serverTimeLeft: 1_000, serverSync: 0, onTimeout };
    const clock = mountHook(useShownClock, props);
    act(() => vi.advanceTimersByTime(1_500));
    expect(clock.result.current).toBe("0.00");
    expect(onTimeout).toHaveBeenCalledTimes(1);

    // The server didn't take the flag: by its clock a second is still left
    clock.rerender({ ...props, serverSync: 1 });
    expect(clock.result.current).toBe("1.00");
    act(() => vi.advanceTimersByTime(1_500));
    expect(onTimeout).toHaveBeenCalledTimes(2);
    clock.unmount();
  });

  it("isn't moved by a change of the device's clock", () => {
    const onTimeout = vi.fn();
    const clock = running({ onTimeout });
    act(() => vi.advanceTimersByTime(1_000));
    // The system clock is set an hour ahead (a time sync, a manual change)
    vi.setSystemTime(Date.now() + 3_600_000);
    act(() => vi.advanceTimersByTime(1_000));
    expect(clock.result.current).toBe("2:58");
    expect(onTimeout).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() - 7_200_000);
    act(() => vi.advanceTimersByTime(1_000));
    expect(clock.result.current).toBe("2:57");
    clock.unmount();
  });
});
