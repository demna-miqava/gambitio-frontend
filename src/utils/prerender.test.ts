import { describe, expect, it, vi } from "vitest";
import { prerenderIsShown, whenReadyToTakeOver } from "./prerender";

const root = (prerendered: boolean) =>
  ({ querySelector: () => (prerendered ? {} : null) }) as unknown as Element;
const html = (prerender?: string) => ({ dataset: { prerender } }) as unknown as HTMLElement;

describe("prerenderIsShown", () => {
  it("is true for a page the server sent that this visit shows", () => {
    expect(prerenderIsShown(root(true), html())).toBe(true);
  });

  it("is false when theme-init.js turned the page off, or there is none", () => {
    expect(prerenderIsShown(root(true), html("off"))).toBe(false);
    expect(prerenderIsShown(root(false), html())).toBe(false);
  });
});

describe("whenReadyToTakeOver", () => {
  it("waits for the page's code", async () => {
    let arrived!: () => void;
    const code = new Promise<void>((resolve) => (arrived = resolve));
    const started = vi.fn();
    void whenReadyToTakeOver(code, 60_000).then(started);
    await Promise.resolve();
    expect(started).not.toHaveBeenCalled();
    arrived();
    await vi.waitFor(() => expect(started).toHaveBeenCalled());
  });

  it("stops waiting after a while", async () => {
    vi.useFakeTimers();
    try {
      const started = vi.fn();
      void whenReadyToTakeOver(new Promise(() => {}), 5_000).then(started);
      await vi.advanceTimersByTimeAsync(4_999);
      expect(started).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(started).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
