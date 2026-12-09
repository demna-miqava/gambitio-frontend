import { describe, expect, it } from "vitest";
import css from "../../../index.css?raw";

// The board's highlight colours are rules in index.css on top of
// chessground's own. Two of equal weight on one square: the later one wins.
const ruleAt = (squareClass: string) => css.indexOf(`.cg-wrap cg-board square.${squareClass} {`);

describe("board highlight colours", () => {
  it("has the last move and the selected square", () => {
    expect(ruleAt("last-move")).toBeGreaterThan(-1);
    expect(ruleAt("selected")).toBeGreaterThan(-1);
  });

  it("shows a premove on its squares even where the last move is highlighted", () => {
    // Moving a piece and then premoving that same piece: its square is both
    expect(ruleAt("current-premove")).toBeGreaterThan(ruleAt("last-move"));
    expect(ruleAt("current-premove")).toBeGreaterThan(ruleAt("selected"));
  });
});
