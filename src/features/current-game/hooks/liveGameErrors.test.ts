import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Chess } from "chess.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_MESSAGE_TYPES } from "@/features/game/constants/websocket-types";
import { useLiveGameMessages } from "./useLiveGameMessages";

// As in useLiveGameMessages.test.ts: the handlers are captured while the hook renders
const handlers = new Map<string, (message: unknown) => void>();
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useMessageDispatcher", () => ({
  useMessageDispatcher: (_dispatcher: unknown, type: string, handler: (message: unknown) => void) => {
    handlers.set(type, handler);
  },
}));
vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => ({
    chessRef: { current: new Chess() },
    cgRef: { current: null },
    color: "white",
    setTurn: () => [],
    inputLockedRef: { current: false },
    setInputLocked: () => {},
  }),
}));
vi.mock("@/features/game/contexts/GameNavigationContext", () => ({
  useGameNavigation: () => ({ goToLastMove: () => {} }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({
  useChessSound: () => ({ playSound: () => {}, playSoundForMove: () => {} }),
}));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

const error = (request: object | undefined, code = "CHAT_RATE_LIMITED") => {
  const requestSync = vi.fn();
  renderToStaticMarkup(
    createElement(() => {
      useLiveGameMessages({
        setGameEnded: () => {},
        setRatingChanges: () => {},
        requestSync,
        turnStartedAtRef: { current: null },
      });
      return null;
    })
  );
  handlers.get(GAME_MESSAGE_TYPES.ERROR)!({
    type: GAME_MESSAGE_TYPES.ERROR,
    data: { message: "Refused", code, request },
  });
};

beforeEach(() => {
  toastError.mockClear();
});

describe("errors from the game socket", () => {
  it("leaves a refused chat message to the chat that sent it", () => {
    error({ type: "spectator_chat", text: "hi" });
    error({ type: "chat", text: "hi" });
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows any other error", () => {
    error({ type: "draw_offer" }, "DRAW_DECLINED");
    expect(toastError).toHaveBeenCalledTimes(1);
  });
});
