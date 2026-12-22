import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useTheme } from "@/context/ThemeContext";
import { isPaletteId } from "@/constants/palettes";
import {
  DEFAULT_BOARD_THEME,
  DEFAULT_PIECE_SET,
  isBoardThemeId,
  isPieceSetId,
} from "@/constants/boardPreferences";
import { useGetSettings } from "./hooks/useGetSettings";
import { useUpdateSettings } from "./hooks/useUpdateSettings";
import type { Settings } from "./types";

type SettingsContextType = {
  settings: Settings | undefined;
  /** Only `mutate`: it's stable, unlike the rest of the mutation's state */
  updateSettings: Pick<ReturnType<typeof useUpdateSettings>, "mutate">;
  /**
   * The saved settings couldn't be loaded. Their controls stay locked (see
   * SettingSwitch) until `retryLoad` gets them
   */
  loadFailed: boolean;
  retryLoad: () => void;
};

const SettingsContext = createContext<SettingsContextType | undefined>(
  undefined
);

export const BEST_MOVE_ARROW_STORAGE_KEY = "gambitio:best-move-arrow";

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { data: settings, isError, refetch } = useGetSettings();
  const loadFailed = isError && !settings;
  const retryLoad = useCallback(() => void refetch(), [refetch]);
  // useMutation returns a new object on every render (and its status changes
  // around each save), which would hand every settings reader (the live game
  // board included) a new context value each time. Its mutate is stable.
  const { mutate } = useUpdateSettings();

  // The palette is saved on the account; the device keeps a copy (in
  // ThemeContext) so the right colours show before settings load and on
  // signed-out pages. Follow the account once it's known: on load, after a
  // change (optimistic) and when a failed save is rolled back.
  const accountPalette = settings?.data?.colorPalette;
  const { palette, setPalette } = useTheme();
  useEffect(() => {
    if (isPaletteId(accountPalette) && accountPalette !== palette) {
      setPalette(accountPalette);
    }
  }, [accountPalette, palette, setPalette]);

  // Apply board theme, piece set, and blindfold mode to <html> so every board
  // updates live and persists across reloads before first paint (theme-init.js).
  const accountBoardTheme = settings?.data?.boardTheme;
  const accountPieceSet = settings?.data?.pieceSet;
  const blindfoldEnabled = settings?.data?.blindfoldModeEnabled ?? false;
  const accountBestMoveArrow = settings?.data?.bestMoveArrowEnabled;

  useEffect(() => {
    if (typeof document === "undefined") return;
    const theme = isBoardThemeId(accountBoardTheme) ? accountBoardTheme : DEFAULT_BOARD_THEME;
    document.documentElement.dataset.boardTheme = theme;
    try {
      localStorage.setItem("boardTheme", JSON.stringify(theme));
    } catch {
      // Storage blocked
    }
  }, [accountBoardTheme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const set = isPieceSetId(accountPieceSet) ? accountPieceSet : DEFAULT_PIECE_SET;
    document.documentElement.dataset.pieceSet = set;
    try {
      localStorage.setItem("pieceSet", JSON.stringify(set));
    } catch {
      // Storage blocked
    }
  }, [accountPieceSet]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (blindfoldEnabled) {
      document.documentElement.dataset.blindfold = "true";
    } else {
      delete document.documentElement.dataset.blindfold;
    }
  }, [blindfoldEnabled]);

  useEffect(() => {
    if (typeof accountBestMoveArrow !== "boolean") return;
    try {
      localStorage.setItem(BEST_MOVE_ARROW_STORAGE_KEY, String(accountBestMoveArrow));
    } catch {
      // Storage blocked
    }
  }, [accountBestMoveArrow]);

  const value = useMemo(
    () => ({
      settings: settings?.data,
      updateSettings: { mutate },
      loadFailed,
      retryLoad,
    }),
    [settings?.data, mutate, loadFailed, retryLoad]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

const GUEST_SETTINGS: SettingsContextType = {
  settings: undefined,
  updateSettings: { mutate: () => {} },
  loadFailed: false,
  retryLoad: () => {},
};

/**
 * For the pages a visitor can open without an account (PublicLayout): no
 * saved settings to load, so everything that reads them gets its defaults,
 * as it does while a signed-in user's settings are on their way.
 */
export function GuestSettingsProvider({ children }: { children: React.ReactNode }) {
  return <SettingsContext.Provider value={GUEST_SETTINGS}>{children}</SettingsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }

  return context;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalSettings() {
  return useContext(SettingsContext);
}
