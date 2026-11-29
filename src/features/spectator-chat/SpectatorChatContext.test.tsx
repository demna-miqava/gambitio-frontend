import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_MESSAGE_TYPES } from "@/features/game/constants/websocket-types";
import { mountHook } from "@/hooks/testing/mountHook";
import { gameMessages } from "@/services/websocketMessageDispatcher";
import { recordServerDate, resetServerClock } from "@/utils/serverClock";
import { SpectatorChatProvider, useSpectatorChat } from "./SpectatorChatContext";

const VIEWER = 1;
const page = vi.hoisted(() => ({ blocked: [] as { id: number }[], gameEnded: false }));

vi.mock("@/features/current-game/contexts/LiveGameContext", () => ({
  useLiveGame: () => ({ sendMessage: () => true, isConnected: true, gameEnded: page.gameEnded, announce: () => {} }),
}));
vi.mock("@/features/moderation/hooks/useBlocks", () => ({
  useBlockedUsers: () => ({ data: page.blocked }),
}));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: VIEWER }) }));

const message = (id: number, userId: number) => ({ id: String(id), userId, username: `u${userId}`, text: `m${id}`, at: id });

const setup = () => {
  page.blocked = [];
  page.gameEnded = false;
  const chat = mountHook(useSpectatorChat, undefined, (children: ReactNode) => (
    <SpectatorChatProvider>{children}</SpectatorChatProvider>
  ));
  const receive = (type: string, body: object) => act(() => gameMessages.dispatch({ type, ...body }));
  const state = (messages: ReturnType<typeof message>[], closesAt: number | null = null) =>
    receive(GAME_MESSAGE_TYPES.INITIAL_GAME_STATE, {
      data: { spectatorChat: { enabled: true, reason: null, messages, closesAt } },
    });
  const said = (id: number, userId: number) =>
    receive(GAME_MESSAGE_TYPES.SPECTATOR_CHAT, { data: message(id, userId) });
  return { chat, receive, state, said };
};

beforeEach(() => {
  vi.useFakeTimers();
  resetServerClock();
});
afterEach(() => {
  vi.useRealTimers();
  resetServerClock();
});

describe("the spectator chat", () => {
  it("keeps the note about a refused message until the viewer's own message goes through", () => {
    const { chat, receive, state, said } = setup();
    state([]);
    receive(GAME_MESSAGE_TYPES.ERROR, {
      data: { message: "Too fast", code: "CHAT_RATE_LIMITED", request: { type: "spectator_chat", text: "hi" } },
    });
    expect(chat.result.current.error).toMatch(/too fast/);

    said(1, 5);
    expect(chat.result.current.error).toMatch(/too fast/);

    said(2, VIEWER);
    expect(chat.result.current.error).toBeNull();
    chat.unmount();
  });

  it("doesn't count what was read as unread when its writer is blocked", () => {
    const { chat, state, said } = setup();
    state([message(1, 2), message(2, 3)]);
    expect(chat.result.current.unread).toBe(0);
    said(3, 2);
    expect(chat.result.current.unread).toBe(1);

    // The writer of the last message read is blocked: it leaves the list
    page.blocked = [{ id: 3 }];
    chat.rerender(undefined);
    expect(chat.result.current.messages.map((m) => m.id)).toEqual(["1", "3"]);
    expect(chat.result.current.unread).toBe(1);

    // A blocked writer's own unread message isn't counted either
    page.blocked = [{ id: 2 }, { id: 3 }];
    chat.rerender(undefined);
    expect(chat.result.current.unread).toBe(0);
    chat.unmount();
  });

  it("closes writing at the server's time on a device whose clock is behind", () => {
    // The server's clock is an hour ahead of this device's
    for (let i = 0; i < 3; i++) recordServerDate(new Date(Date.now() + 3_600_000).toUTCString());
    const { chat, state } = setup();
    page.gameEnded = true;
    state([], Date.now() + 3_600_000 + 60_000);
    expect(chat.result.current.open).toBe(true);
    act(() => vi.advanceTimersByTime(62_000));
    expect(chat.result.current.open).toBe(false);
    chat.unmount();
  });
});
