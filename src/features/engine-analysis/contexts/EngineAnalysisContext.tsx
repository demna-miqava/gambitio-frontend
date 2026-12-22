import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  BEST_MOVE_ARROW_STORAGE_KEY,
  useOptionalSettings,
} from "@/features/settings/SettingsContext";
import type { EvaluationLine } from "../types";

export interface EngineAnalysisState {
  score: number; // Centipawns from White's perspective
  mate?: number; // Mate in X moves (positive = white winning, negative = black)
  lines: EvaluationLine[];
  depth: number;
  isAnalyzing: boolean;
  fen: string; // FEN position these lines belong to
}

interface EngineAnalysisContextValue {
  analysis: EngineAnalysisState;
  setAnalysis: (analysis: Partial<EngineAnalysisState>) => void;
  clearAnalysis: () => void;
  engineEnabled: boolean;
  setEngineEnabled: (value: boolean) => void;
  showBestMoveArrow: boolean;
  setShowBestMoveArrow: (value: boolean) => void;
}

const readBestMoveArrow = () => {
  try {
    return localStorage.getItem(BEST_MOVE_ARROW_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
};

const defaultAnalysis: EngineAnalysisState = {
  score: 0,
  mate: undefined,
  lines: [],
  depth: 0,
  isAnalyzing: false,
  fen: "",
};

const AnalysisContext = createContext<EngineAnalysisContextValue | null>(null);

interface EngineAnalysisProviderProps {
  children: ReactNode;
  defaultEnabled?: boolean;
}

export const EngineAnalysisProvider = ({
  children,
  defaultEnabled = false,
}: EngineAnalysisProviderProps) => {
  const [analysis, setAnalysisState] =
    useState<EngineAnalysisState>(defaultAnalysis);
  const [engineEnabled, setEngineEnabled] = useState(defaultEnabled);
  const settingsCtx = useOptionalSettings();
  const accountBestMoveArrow = settingsCtx?.settings?.bestMoveArrowEnabled;
  const [localShowBestMoveArrow, setLocalShowBestMoveArrow] = useState(readBestMoveArrow);
  const showBestMoveArrow =
    typeof accountBestMoveArrow === "boolean" ? accountBestMoveArrow : localShowBestMoveArrow;
  const hasAccountSettings = Boolean(settingsCtx?.settings);
  const updateSettings = settingsCtx?.updateSettings;

  const setShowBestMoveArrow = useCallback(
    (next: boolean) => {
      setLocalShowBestMoveArrow(next);
      try {
        localStorage.setItem(BEST_MOVE_ARROW_STORAGE_KEY, String(next));
      } catch {
        // Kept for this page view only
      }
      if (hasAccountSettings && updateSettings) {
        updateSettings.mutate({ bestMoveArrowEnabled: next });
      }
    },
    [hasAccountSettings, updateSettings]
  );

  const setAnalysis = useCallback((partial: Partial<EngineAnalysisState>) => {
    setAnalysisState((prev) => {
      return { ...prev, ...partial };
    });
  }, []);

  const clearAnalysis = useCallback(() => {
    setAnalysisState(defaultAnalysis);
  }, []);

  const value = useMemo<EngineAnalysisContextValue>(
    () => ({
      analysis,
      setAnalysis,
      clearAnalysis,
      engineEnabled,
      setEngineEnabled,
      showBestMoveArrow,
      setShowBestMoveArrow,
    }),
    [analysis, setAnalysis, clearAnalysis, engineEnabled, setEngineEnabled, showBestMoveArrow, setShowBestMoveArrow]
  );

  return (
    <AnalysisContext.Provider value={value}>
      {children}
    </AnalysisContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAnalysis = () => {
  const context = useContext(AnalysisContext);
  if (!context) {
    throw new Error("useAnalysis must be used within EngineAnalysisProvider");
  }
  return context;
};
