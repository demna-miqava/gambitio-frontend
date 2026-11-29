import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createRoot } from "../utils/analysisTree";
import { AnalysisMoveControls } from "./AnalysisMoveControls";

const game = vi.hoisted(() => ({ downloadPgn: vi.fn(), moves: 1 }));

vi.mock("../contexts/ArchiveGameContext", () => ({
  useArchiveGame: () => ({
    downloadPgn: game.downloadPgn,
    isAtStart: true,
    isAtEnd: true,
    isInVariation: false,
    hasAnalysis: false,
    root: { ...createRoot(), children: Array.from({ length: game.moves }, () => createRoot()) },
  }),
}));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({ useChessBoardContext: () => ({ flipBoard: () => {} }) }));
// The phone menu, drawn open
vi.mock("@/components/ui/dropdown-menu", () => {
  const Open = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    DropdownMenu: Open,
    DropdownMenuTrigger: Open,
    DropdownMenuContent: Open,
    DropdownMenuSeparator: () => null,
    DropdownMenuItem: ({
      children,
      onSelect,
      disabled,
    }: {
      children?: ReactNode;
      onSelect?: () => void;
      disabled?: boolean;
    }) => (
      <button type="button" data-item="" data-action={onSelect === game.downloadPgn ? "download" : undefined} disabled={disabled}>
        {children}
      </button>
    ),
  };
});

const downloadItem = () => renderToStaticMarkup(<AnalysisMoveControls />).match(/<button[^>]*data-action="download"[^>]*>.*?<\/button>/)?.[0];

describe("the phone's More actions menu on an analysis board", () => {
  it("offers Download PGN, as the desktop header's menu does", () => {
    game.moves = 1;
    expect(downloadItem()).toContain("Download PGN");
    expect(downloadItem()).not.toContain("disabled");
  });

  it("has it disabled while there are no moves to save", () => {
    game.moves = 0;
    expect(downloadItem()).toContain("disabled");
  });
});
