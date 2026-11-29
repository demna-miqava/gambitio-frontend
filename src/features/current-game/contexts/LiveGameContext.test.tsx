import { act, type ReactNode } from "react";
import { Chess } from "chess.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_MESSAGE_TYPES } from "@/features/game/constants/websocket-types";
import { mountHook } from "@/hooks/testing/mountHook";
import { gameMessages } from "@/services/websocketMessageDispatcher";
import type { Game } from "@/types";
import { LiveGameProvider, useLiveGame } from "./LiveGameContext";

const board = vi.hoisted(() => ({ current: null as unknown }));
const socket = vi.hoisted(() => ({ status: "connecting", sent: [] as string[] }));

vi.mock("@/features/game/contexts/ChessBoardContext", () => ({
  useChessBoardContext: () => board.current,
}));
vi.mock("@/features/game/contexts/GameNavigationContext", () => ({
  useGameNavigation: () => ({ goToLastMove: () => {} }),
}));
vi.mock("@/features/game/contexts/ChessSoundContext", () => ({
  useChessSound: () => ({ playSound: () => {}, playSoundForMove: () => {} }),
}));
vi.mock("@/features/game/hooks/useGameWebSocket", () => ({
  useGameWebSocket: () => ({
    status: socket.status,
    sendMessage: (message: string) => socket.sent.push(message),
    getWebSocket: () => ({ readyState: socket.status === "open" ? 1 : 3 }),
  }),
}));
vi.mock("@/features/settings/SettingsContext", () => ({
  useSettings: () => ({ settings: { autoPromoteToQueenEnabled: false } }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: () => {} }),
}));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));
vi.mock("sonner", () => ({ toast: { error: () => {} } }));

type MoveHandler = (from: string, to: string) => void;
type BoardConfig = { movable?: { color?: string }; events?: { move?: MoveHandler } };

const GAME = {
  id: 7,
  status: "in_progress",
  whitePlayer: { id: 1, username: "ann" },
  blackPlayer: { id: 2, username: "bob" },
} as unknown as Game;

/** White (user 1) on the live game page, with the socket in `socket.status` */
const setup = (fen?: string) => {
  const chess = new Chess(fen);
  const cg = { set: vi.fn<(config: BoardConfig) => void>(), playPremove: vi.fn(), cancelMove: vi.fn(), stop: vi.fn() };
  const inputLockedRef = { current: false };
  board.current = {
    chessRef: { current: chess },
    cgRef: { current: cg },
    color: "white",
    setTurn: () => [],
    getMoves: () => [],
    inputLockedRef,
    setInputLocked: (locked: boolean) => {
      inputLockedRef.current = locked;
    },
  };
  socket.status = "connecting";
  socket.sent = [];
  const page = mountHook(useLiveGame, undefined, (children: ReactNode) => (
    <LiveGameProvider game={GAME}>{children}</LiveGameProvider>
  ));
  const connection = (status: string) => {
    socket.status = status;
    page.rerender(undefined);
  };
  const serverState = (pgn = "") =>
    act(() =>
      gameMessages.dispatch({
        type: GAME_MESSAGE_TYPES.INITIAL_GAME_STATE,
        data: { pgn, isFinished: false, clockRunning: false, whiteTimeLeft: 180_000, blackTimeLeft: 180_000 },
      })
    );
  const configs = () => cg.set.mock.calls.map(([config]) => config);
  /** Who the board lets move, as last set */
  const movable = () => configs().filter((config) => config.movable).at(-1)?.movable?.color;
  /** A piece dropped on the board, as Chessground reports it */
  const drop: MoveHandler = (from, to) => {
    const onMove = configs().filter((config) => config.events?.move).at(-1)!.events!.move!;
    act(() => onMove(from, to));
  };
  return { page, chess, cg, inputLockedRef, connection, serverState, movable, drop };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the board's lock around a reconnect", () => {
  it("stays locked after the socket opens until the server's position has arrived", () => {
    const { page, inputLockedRef, connection, serverState, movable } = setup();
    expect(inputLockedRef.current).toBe(true);

    connection("open");
    expect(inputLockedRef.current).toBe(true);
    expect(movable()).toBeUndefined();

    serverState();
    expect(inputLockedRef.current).toBe(false);
    expect(movable()).toBe("white");

    // The connection drops and comes back: the position here may be an old one
    connection("reconnecting");
    expect(inputLockedRef.current).toBe(true);
    connection("open");
    expect(inputLockedRef.current).toBe(true);
    expect(movable()).toBeUndefined();
    serverState("1. e4 e5");
    expect(inputLockedRef.current).toBe(false);
    expect(movable()).toBe("white");
    page.unmount();
  });

  it("unlocks anyway if the position doesn't come", () => {
    const { page, inputLockedRef, connection, movable } = setup();
    connection("open");
    act(() => vi.advanceTimersByTime(10_000));
    expect(inputLockedRef.current).toBe(false);
    expect(movable()).toBe("white");
    page.unmount();
  });
});

describe("a pawn dropped on the last rank", () => {
  const PROMOTION_FEN = "8/4P3/8/8/8/8/8/k6K w - - 0 1";

  it("asks for the piece while the game is on", () => {
    const { page, connection, serverState, drop } = setup(PROMOTION_FEN);
    connection("open");
    serverState();
    // serverState loaded an empty PGN: back to the promotion position
    (board.current as { chessRef: { current: Chess } }).chessRef.current.load(PROMOTION_FEN);
    drop("e7", "e8");
    expect(page.result.current.pendingPromotion).toEqual({ from: "e7", to: "e8" });
    page.unmount();
  });

  it("is put back, with no piece asked for, once the board is locked", () => {
    const { page, cg, inputLockedRef, connection, serverState, drop } = setup(PROMOTION_FEN);
    connection("open");
    serverState();
    (board.current as { chessRef: { current: Chess } }).chessRef.current.load(PROMOTION_FEN);
    // The game ended as the pawn was dropped: the lock is set at once, the
    // drop is reported a moment later
    inputLockedRef.current = true;
    drop("e7", "e8");
    expect(page.result.current.pendingPromotion).toBeNull();
    // The board is set back to the game's position, with nothing to move
    expect(cg.set.mock.lastCall![0]).toMatchObject({ fen: PROMOTION_FEN, movable: { color: undefined } });
    page.unmount();
  });
});
