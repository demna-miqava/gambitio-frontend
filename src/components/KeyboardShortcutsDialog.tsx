import { useEffect, useState } from "react";
import { Keyboard } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const OPEN_SHORTCUTS_EVENT = "gambitio:open-shortcuts";

export const openKeyboardShortcutsDialog = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT));
  }
};

interface ShortcutGroup {
  title: string;
  items: { keys: string[]; label: string }[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: "Board & Moves",
    items: [
      { keys: ["←", "→"], label: "Previous / next move" },
      { keys: ["Home", "End"], label: "First / last move" },
      { keys: ["F"], label: "Flip board" },
      { keys: ["M"], label: "Focus keyboard move input (SAN or e2e4)" },
      { keys: ["Esc"], label: "Cancel promotion picker or dialog" },
    ],
  },
  {
    title: "Live Games & Training",
    items: [
      { keys: ["Z"], label: "Toggle Focus Mode during a live game" },
      { keys: ["R"], label: "Restart endgame exercise or conversion drill" },
      { keys: ["L"], label: "Jump back to live position in Study Room" },
      { keys: ["P"], label: "Pause / resume Table Mode clock" },
      { keys: ["Space"], label: "Tap clock in Table Mode (clock-only)" },
    ],
  },
  {
    title: "Navigation",
    items: [
      { keys: ["/"], label: "Focus player search" },
      { keys: ["⌘/Ctrl", "B"], label: "Toggle sidebar" },
      { keys: ["?"], label: "Show keyboard shortcuts" },
    ],
  },
];

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select, [contenteditable='true']"));

/**
 * Global keyboard shortcuts cheat-sheet dialog. Opens when pressing "?" outside
 * text inputs, or when triggered from Game Settings.
 */
export const KeyboardShortcutsDialog = () => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "?") return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      setOpen((prev) => !prev);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Keyboard className="size-4 text-muted-foreground" aria-hidden="true" />
            Keyboard shortcuts
          </DialogTitle>
          <DialogDescription>
            Navigate boards, type moves, and control games without reaching for the mouse.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {GROUPS.map((group) => (
            <section key={group.title} aria-label={group.title} className="space-y-1.5">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {group.title}
              </h3>
              <ul className="divide-y divide-border/60 rounded-lg border border-border/80 bg-muted/30">
                {group.items.map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="text-foreground">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((key) => (
                        <kbd
                          key={key}
                          className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground shadow-2xs"
                        >
                          {key}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
