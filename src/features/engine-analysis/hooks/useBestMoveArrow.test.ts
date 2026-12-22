import { act, createElement, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAnalysisTree } from "@/features/archive-game/hooks/useAnalysisTree";
import { mountHook } from "@/features/puzzles/testing/mountHook";
import type { Settings } from "@/features/settings/types";
import { setStorageAccount } from "@/utils/userStorage";
import { EngineAnalysisProvider, useAnalysis } from "../contexts/EngineAnalysisContext";
import { useBestMoveArrow } from "./useBestMoveArrow";

const mocks = vi.hoisted(() => ({
  setAutoShapes: vi.fn(),
  destroyed: false,
  optionalSettings: undefined as
    | { settings: Settings | undefined; updateSettings: { mutate: (patch: Partial<Settings>) => void } }
    | undefined,
}));

vi.mock("@/features/settings/SettingsContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/settings/SettingsContext")>();
  return {
    ...actual,
    useOptionalSettings: () => mocks.optionalSettings ?? actual.useOptionalSettings(),
  };
});

vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({
    cgRef: {
      current: {
        setAutoShapes: mocks.setAutoShapes,
        state: { dom: { get destroyed() { return mocks.destroyed; } } },
      },
    },
  }),
}));

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const OTHER_FEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

const makeStorage = () => {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
};

beforeEach(() => {
  mocks.setAutoShapes.mockReset();
  mocks.destroyed = false;
  mocks.optionalSettings = undefined;
  setStorageAccount(null);
  vi.stubGlobal("localStorage", makeStorage());
});

afterEach(() => {
  setStorageAccount(null);
  vi.unstubAllGlobals();
});

const useBoardBestMoveArrow = (props: { fen: string; fallbackBestMove?: string }) => {
  useBestMoveArrow(props.fen, props.fallbackBestMove);
  return useAnalysis();
};

const mountWithEngine = (fen: string, defaultEnabled = true, fallbackBestMove?: string) =>
  mountHook(useBoardBestMoveArrow, { fen, fallbackBestMove }, ({ children }: { children: ReactNode }) =>
    createElement(EngineAnalysisProvider, { defaultEnabled, children })
  );

describe("useBestMoveArrow", () => {
  it("draws the engine's top move as a paleBlue arrow when enabled, and hides it when toggled off", async () => {
    const hook = await mountWithEngine(START_FEN);

    await act(async () => {
      hook.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 30, depth: 18, pv: ["g1f3", "d7d5"] }],
      });
    });

    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "g1", dest: "f3", brush: "paleBlue" },
    ]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(false);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(true);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "g1", dest: "f3", brush: "paleBlue" },
    ]);

    await hook.unmount();
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);
  });

  it("remembers the toggle preference in localStorage across mounts", async () => {
    const first = await mountWithEngine(START_FEN);
    await act(async () => {
      first.current.setShowBestMoveArrow(false);
    });
    await first.unmount();

    const second = await mountWithEngine(START_FEN);
    expect(second.current.showBestMoveArrow).toBe(false);

    await act(async () => {
      second.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 25, depth: 15, pv: ["e2e4"] }],
      });
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);
    await second.unmount();
  });

  it("clears the arrow when the engine is off or the analysis is for a different position", async () => {
    const hook = await mountWithEngine(START_FEN);

    await act(async () => {
      hook.current.setAnalysis({
        fen: OTHER_FEN,
        lines: [{ multipv: 1, score: 20, depth: 14, pv: ["e7e5"] }],
      });
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await act(async () => {
      hook.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 20, depth: 14, pv: ["e2e4"] }],
      });
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "e2", dest: "e4", brush: "paleBlue" },
    ]);

    await act(async () => {
      hook.current.setEngineEnabled(false);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await hook.unmount();
  });

  it("falls back to the game review best move when the live engine is off, and still respects the toggle", async () => {
    const hook = await mountWithEngine(START_FEN, false, "d2d4");

    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "d2", dest: "d4", brush: "paleBlue" },
    ]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(false);
    });
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await act(async () => {
      hook.current.setShowBestMoveArrow(true);
      hook.current.setEngineEnabled(true);
      hook.current.setAnalysis({
        fen: START_FEN,
        lines: [{ multipv: 1, score: 30, depth: 18, pv: ["e2e4"] }],
      });
    });
    // Live engine takes priority over the review fallback
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "e2", dest: "e4", brush: "paleBlue" },
    ]);

    await hook.unmount();
  });

  it("keeps the saved toggle preference when a signed-in user opens useAnalysisTree", async () => {
    setStorageAccount("user_a");
    const first = await mountWithEngine(START_FEN);
    await act(async () => {
      first.current.setShowBestMoveArrow(false);
    });
    await first.unmount();

    // ArchiveGameProvider (useAnalysisTree) wraps EngineAnalysisProvider and drops legacy
    // "gambitio:analysis:*" keys during its initial render before EngineAnalysisProvider mounts
    const TreeOuterWrapper = ({ children }: { children: ReactNode }) => {
      useAnalysisTree({ storageKey: "board" });
      return createElement(EngineAnalysisProvider, { defaultEnabled: true, children });
    };
    const second = await mountHook(useAnalysis, undefined, TreeOuterWrapper);
    expect(second.current.showBestMoveArrow).toBe(false);
    await second.unmount();
  });

  it("ignores malformed or non-move UCI strings, normalizes uppercase UCI, and skips cleanup on destroyed boards", async () => {
    const invalid = await mountWithEngine(START_FEN, false, "(none)");
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);
    await invalid.unmount();

    const sameSquare = await mountWithEngine(START_FEN, false, "e4e4");
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);
    await sameSquare.unmount();

    const upper = await mountWithEngine(START_FEN, false, "G1F3");
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "g1", dest: "f3", brush: "paleBlue" },
    ]);

    mocks.setAutoShapes.mockClear();
    mocks.destroyed = true;
    await upper.unmount();
    expect(mocks.setAutoShapes).not.toHaveBeenCalled();
  });

  it("syncs with account Settings when loaded and saves toggles back via updateSettings", async () => {
    const mutate = vi.fn();
    let setAccountArrow!: (next: boolean) => void;

    const FakeSettingsWrapper = ({ children }: { children: ReactNode }) => {
      const [bestMoveArrowEnabled, setBestMoveArrowEnabled] = useState(false);
      setAccountArrow = setBestMoveArrowEnabled;
      mocks.optionalSettings = {
        settings: { bestMoveArrowEnabled } as Settings,
        updateSettings: {
          mutate: (patch) => {
            mutate(patch);
            if (typeof patch.bestMoveArrowEnabled === "boolean") {
              setBestMoveArrowEnabled(patch.bestMoveArrowEnabled);
            }
          },
        },
      };
      return createElement(EngineAnalysisProvider, { defaultEnabled: false, children });
    };

    const hook = await mountHook(
      useBoardBestMoveArrow,
      { fen: START_FEN, fallbackBestMove: "d2d4" },
      FakeSettingsWrapper
    );

    // Account setting starts false -> overrides default localStorage true
    expect(hook.current.showBestMoveArrow).toBe(false);
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    // Toggling via BestMoveArrowToggle / setShowBestMoveArrow mutates account settings
    await act(async () => {
      hook.current.setShowBestMoveArrow(true);
    });
    expect(mutate).toHaveBeenCalledWith({ bestMoveArrowEnabled: true });
    expect(hook.current.showBestMoveArrow).toBe(true);
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([
      { orig: "d2", dest: "d4", brush: "paleBlue" },
    ]);

    // Toggling from /settings updates the board arrow immediately
    await act(async () => {
      setAccountArrow(false);
    });
    expect(hook.current.showBestMoveArrow).toBe(false);
    expect(mocks.setAutoShapes).toHaveBeenLastCalledWith([]);

    await hook.unmount();
  });
});
