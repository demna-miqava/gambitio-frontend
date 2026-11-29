import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PuzzleStatus } from "../../types/puzzle.types";
import { PuzzleActionButtons } from "./PuzzleActionButtons";

const noop = () => {};
const buttons = (status: PuzzleStatus, autoAdvance?: boolean) =>
  renderToStaticMarkup(
    <PuzzleActionButtons
      status={status}
      onRetry={noop}
      onNextPuzzle={noop}
      onHint={noop}
      onShowSolution={noop}
      autoAdvance={autoAdvance}
    />
  );

describe("the buttons under a puzzle", () => {
  it("offer a hint while solving, then Retry and Solution after a miss, and Next after a solve", () => {
    expect(buttons("solving")).toContain("Show a hint");
    expect(buttons("failed")).toContain("Retry");
    expect(buttons("failed")).toContain("Solution");
    expect(buttons("success")).toContain("Next puzzle");
  });

  it.each<PuzzleStatus>(["solving", "failed", "success"])(
    "are left out of the timed modes while %s: no hint, and the next puzzle comes by itself",
    (status) => {
      expect(buttons(status, true)).toBe("");
    }
  );
});
