import { act, createElement, useEffect, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { mountHook, mountTree } from "./mountHook";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("runs a hook's effects, renders it again on a state change and cleans up on unmount", async () => {
  vi.useFakeTimers();
  const log: string[] = [];
  const useCounter = ({ label }: { label: string }) => {
    const [count, setCount] = useState(0);
    useEffect(() => {
      log.push(`effect ${label} ${count}`);
      const timer = setTimeout(() => setCount((n) => n + 1), 1_000);
      return () => {
        clearTimeout(timer);
        log.push(`cleanup ${label} ${count}`);
      };
    }, [label, count]);
    return { count, add: () => setCount((n) => n + 1) };
  };

  const hook = await mountHook(useCounter, { label: "a" });
  expect(hook.current.count).toBe(0);
  await act(async () => hook.current.add());
  expect(hook.current.count).toBe(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1_000);
  });
  expect(hook.current.count).toBe(2);
  await hook.rerender({ label: "b" });
  await hook.unmount();
  expect(log).toEqual([
    "effect a 0",
    "cleanup a 0",
    "effect a 1",
    "cleanup a 1",
    "effect a 2",
    "cleanup a 2",
    "effect b 2",
    "cleanup b 2",
  ]);
});

it("mounts components that draw elements, and runs their effects", async () => {
  const log: string[] = [];
  const Row = ({ label }: { label: string }) => {
    useEffect(() => {
      log.push(`shown ${label}`);
      return () => void log.push(`gone ${label}`);
    }, [label]);
    return createElement("li", { className: "row" }, label);
  };
  const list = (labels: string[]) =>
    createElement(
      "ul",
      null,
      labels.map((label) => createElement(Row, { key: label, label }))
    );
  const mounted = await mountTree(list(["a", "b"]));
  await mounted.rerender(list(["b", "c"]));
  await mounted.unmount();
  expect(log).toEqual(["shown a", "shown b", "gone a", "shown c", "gone b", "gone c"]);
});
