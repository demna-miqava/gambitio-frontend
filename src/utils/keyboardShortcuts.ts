/** Fired on window to open the keyboard shortcuts dialog (KeyboardShortcutsDialog listens). */
export const OPEN_SHORTCUTS_EVENT = "gambitio:open-shortcuts";

export const openKeyboardShortcutsDialog = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT));
  }
};
