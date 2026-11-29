import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useMoveNavigation } from "./useMoveNavigation";

type Navigation = ReturnType<typeof useMoveNavigation>;
type Action = "goToPreviousMove" | "goToFirstMove" | "goToNextMove" | "goToLastMove";

// As in useMoveNavigation.test.tsx: server rendering runs the state transitions
function navigate(totalMoves: number, actions: Action[]) {
  let result: Navigation;
  function Harness() {
    const navigation = useMoveNavigation(totalMoves);
    const [step, setStep] = useState(0);
    if (step < actions.length) {
      navigation[actions[step]]();
      setStep(step + 1);
    }
    result = navigation;
    return null;
  }
  renderToStaticMarkup(<Harness />);
  return result!;
}

describe("move navigation before the first move", () => {
  it.each(["goToPreviousMove", "goToFirstMove"] as const)("has no history to go to with %s", (action) => {
    const navigation = navigate(0, [action]);
    expect(navigation.viewingIndex).toBeNull();
    expect(navigation.isViewingHistory).toBe(false);
    expect(navigation.currentIndex).toBe(0);
    expect(navigation.isAtStart).toBe(true);
    expect(navigation.isAtEnd).toBe(true);
  });

  it("still goes to the start once there are moves", () => {
    expect(navigate(1, ["goToPreviousMove"]).viewingIndex).toBe(0);
    expect(navigate(3, ["goToFirstMove"]).viewingIndex).toBe(0);
  });
});
