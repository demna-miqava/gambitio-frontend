import { createElement, useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountTree } from "@/features/puzzles/testing/mountHook";
import { AnalysisPanel } from "./AnalysisPanel";

// Everything around the two review blocks is left out; they only say when
// they are on the page
const mounted = vi.hoisted(() => [] as string[]);
const Nothing = vi.hoisted(() => () => null);
const Children = vi.hoisted(() => ({ children }: { children?: ReactNode }) => children);

vi.mock("@/features/game-review/components/GameReviewPanel", () => ({
  GameReviewPanel: () => {
    useEffect(() => void mounted.push("desktop review"), []);
    return null;
  },
}));
vi.mock("@/features/game-review/components/GameReviewSection", () => ({
  GameReviewSection: () => {
    useEffect(() => void mounted.push("phone review"), []);
    return null;
  },
}));
vi.mock("@/features/game-review/contexts/GameReviewContext", () => ({ useGameReview: () => ({ status: "ready" }) }));
vi.mock("@/features/engine-analysis", () => ({
  BestMoveArrowToggle: Nothing,
  EngineAnalysisPanel: Nothing,
  formatScore: () => "",
  useBestMoveArrow: () => {},
  useAnalysis: () => ({
    engineEnabled: false,
    setEngineEnabled: () => {},
    showBestMoveArrow: true,
    setShowBestMoveArrow: () => {},
    analysis: { lines: [], fen: "", depth: 0, isAnalyzing: false },
  }),
}));
vi.mock("@/features/game/modes/GameModeContext", () => ({ GameModeMoveControls: Nothing, GameModeMovesList: Nothing }));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({ cgRef: { current: null }, flipBoard: () => {} }),
}));
vi.mock("@/features/game/hooks/useFlipBoardKey", () => ({ useFlipBoardKey: () => {} }));
vi.mock("@/features/archive-game/contexts/ArchiveGameContext", async () => {
  const root = (await import("../utils/analysisTree")).createRoot();
  return {
    useArchiveGame: () => ({ currentNode: root, playUci: () => {}, submitTypedMove: () => null, root, path: [] }),
  };
});
vi.mock("@/components/ui/switch", () => ({ Switch: Nothing }));
vi.mock("@/components/ui/label", () => ({ Label: Children }));
vi.mock("@/components/ui/button", () => ({ Button: Children }));
vi.mock("@/components/ui/tooltip", () => ({ Tooltip: Children, TooltipContent: Nothing, TooltipTrigger: Children }));
vi.mock("./MoveStrip", () => ({ MoveStrip: Nothing }));
vi.mock("./AnalysisPanelHeader", () => ({ AnalysisPanelHeader: Nothing }));
vi.mock("@/features/game/components/TypedMoveInput", () => ({ TypedMoveInput: Nothing }));
vi.mock("@/features/openings", () => ({ OpeningName: Nothing }));
vi.mock("../hooks/useLineActions", () => ({
  useLineActions: () => ({ canSaveLine: false, openRepertoire: () => {}, openStudy: () => {}, dialogs: null }),
}));
vi.mock("@/features/share-gif", () => ({ ShareGifButton: Nothing }));
vi.mock("@/features/shared-game", () => ({ ShareLinkButton: Nothing, useShareLink: () => null }));

/** A window this wide: `lg` is whether Tailwind's lg breakpoint is reached */
const windowAt = (lg: boolean) =>
  vi.stubGlobal("window", {
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: (query: string) => ({
      matches: query === "(min-width: 64rem)" ? lg : false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });

beforeEach(() => {
  mounted.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the game review in the analysis panel", () => {
  it("is mounted once on a desktop: the panel's own, not the phone's as well", async () => {
    windowAt(true);
    const panel = await mountTree(createElement(AnalysisPanel));
    expect(mounted).toEqual(["desktop review"]);
    await panel.unmount();
  });

  it("is mounted once on a phone", async () => {
    windowAt(false);
    const panel = await mountTree(createElement(AnalysisPanel));
    expect(mounted).toEqual(["phone review"]);
    await panel.unmount();
  });
});
