import { useId, useRef, useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSettings } from "@/features/settings/SettingsContext";
import { useShortcutKey } from "@/features/game/hooks/useShortcutKey";
import { useLiveGame } from "../contexts/LiveGameContext";

/**
 * Keyboard play: type a move in SAN ("Nf3") or coordinates ("g1f3") and press
 * Enter. Hidden until focused unless "Always show keyboard move input" is on.
 * Press M anytime outside inputs to jump straight into this field.
 */
export const TypeMoveInput = () => {
  const { submitTypedMove, gameEnded } = useLiveGame();
  const { settings } = useSettings();
  const alwaysVisible = settings?.keyboardMoveInputEnabled ?? false;
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const hintId = useId();

  useShortcutKey("m", () => inputRef.current?.focus(), !gameEnded);

  if (gameEnded) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.trim()) return;
    const problem = submitTypedMove(value);
    setError(problem);
    if (!problem) setValue("");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn("space-y-1.5", !alwaysVisible && "sr-only focus-within:not-sr-only")}
    >
      <label htmlFor={inputId} className="text-sm font-medium text-foreground">
        Type a move
      </label>
      <Input
        ref={inputRef}
        id={inputId}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        placeholder="e.g. e4, Nf3, O-O, e7e8q"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="send"
        aria-keyshortcuts="M"
        aria-invalid={error ? true : undefined}
        aria-describedby={hintId}
      />
      <p id={hintId} className="text-xs text-muted-foreground" aria-live="polite">
        {error ?? "Press Enter to play (shortcut: M)."}
      </p>
    </form>
  );
};
