import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { mountTree } from "@/features/puzzles/testing/mountHook";
import { DecorativeBoard } from "./DecorativeBoard";

const board = vi.hoisted(() => ({ built: vi.fn(), destroyed: vi.fn() }));
vi.mock("@lichess-org/chessground", () => ({
  Chessground: (...args: unknown[]) => {
    board.built(...args);
    return { destroy: board.destroyed };
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("builds its board once, however often the page around it renders again", async () => {
  const page = await mountTree(createElement(DecorativeBoard));
  await page.rerender(createElement(DecorativeBoard));
  await page.rerender(createElement(DecorativeBoard, { className: "max-w-md" }));
  expect(board.built).toHaveBeenCalledTimes(1);
  expect(board.destroyed).not.toHaveBeenCalled();

  // Another position is another board
  await page.rerender(createElement(DecorativeBoard, { fen: "8/8/8/8/8/8/8/K6k w - - 0 1" }));
  expect(board.built).toHaveBeenCalledTimes(2);
  await page.unmount();
  expect(board.destroyed).toHaveBeenCalledTimes(2);
});
