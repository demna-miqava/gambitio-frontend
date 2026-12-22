import { createElement } from "react";
import "@/assets/pieces/chessground.merida.css";
import { cn } from "@/lib/utils";
import {
  BOARD_THEMES,
  DEFAULT_BOARD_THEME,
  DEFAULT_PIECE_SET,
  PIECE_SETS,
  isBoardThemeId,
  isPieceSetId,
} from "@/constants/boardPreferences";
import { useSettings } from "../SettingsContext";
import { SettingList, SettingSwitch } from "../components/SettingSwitch";

export const BoardSettingsForm = () => {
  const { settings, updateSettings, loadFailed } = useSettings();
  const disabled = !settings || loadFailed;
  const currentTheme = isBoardThemeId(settings?.boardTheme) ? settings.boardTheme : DEFAULT_BOARD_THEME;
  const currentPieceSet = isPieceSetId(settings?.pieceSet) ? settings.pieceSet : DEFAULT_PIECE_SET;

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <div>
          <h3 className="text-sm font-medium text-foreground">Board theme</h3>
          <p className="text-xs text-muted-foreground">Choose the square colors for every board.</p>
        </div>
        <div role="radiogroup" aria-label="Board theme" className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {BOARD_THEMES.map((theme) => {
            const active = currentTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => updateSettings.mutate({ boardTheme: theme.id })}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-xl border p-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                  active
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                )}
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 grid-cols-2 grid-rows-2 overflow-hidden rounded-md ring-1 ring-black/10"
                >
                  <span style={{ backgroundColor: theme.lightSwatch }} />
                  <span style={{ backgroundColor: theme.darkSwatch }} />
                  <span style={{ backgroundColor: theme.darkSwatch }} />
                  <span style={{ backgroundColor: theme.lightSwatch }} />
                </span>
                <span className="text-xs font-medium">{theme.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5">
        <div>
          <h3 className="text-sm font-medium text-foreground">Piece set</h3>
          <p className="text-xs text-muted-foreground">Select the visual style of chess pieces.</p>
        </div>
        <div role="radiogroup" aria-label="Piece set" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PIECE_SETS.map((set) => {
            const active = currentPieceSet === set.id;
            return (
              <button
                key={set.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => updateSettings.mutate({ pieceSet: set.id })}
                className={cn(
                  "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                  active
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{set.name}</span>
                  <span
                    data-piece-set={set.id}
                    aria-hidden="true"
                    className="inline-flex items-center gap-0.5"
                  >
                    <span className="cg-wrap relative inline-block size-6">
                      {createElement("piece", { className: "knight white block size-6 bg-contain bg-no-repeat" })}
                    </span>
                    <span className="cg-wrap relative inline-block size-6">
                      {createElement("piece", { className: "queen black block size-6 bg-contain bg-no-repeat" })}
                    </span>
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">{set.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      <SettingList>
        <SettingSwitch
          name="boardCoordinatesEnabled"
          label="Show board coordinates"
          description="Display a–h and 1–8 along the edges of the board"
        />
        <SettingSwitch
          name="moveHighlightEnabled"
          label="Highlight moves"
          description="Highlight the last move played on the board"
        />
        <SettingSwitch
          name="bestMoveArrowEnabled"
          label="Show best-move arrow"
          description="Draw the top move as an arrow on the board during engine analysis and game review"
        />
        <SettingSwitch
          name="soundsEnabled"
          label="Play sounds"
          description="Play sound effects for moves and game events"
        />
        <SettingSwitch
          name="blindfoldModeEnabled"
          label="Blindfold mode"
          description="Hide pieces on active boards for visualization training"
        />
        <SettingSwitch
          name="keyboardMoveInputEnabled"
          label="Always show keyboard move input"
          description="Keep the move text box visible so you can type moves (e.g. Nf3, O-O, e2e4) or press M to focus it"
        />
      </SettingList>
    </div>
  );
};
