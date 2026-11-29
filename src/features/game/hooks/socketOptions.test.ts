import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { useMatchmaking } from "@/features/matchmaking/hooks/useMatchmaking";
import { useGameWebSocket } from "./useGameWebSocket";

type SocketOptions = { filter?: (message: MessageEvent) => boolean; disableJson?: boolean; onMessage?: unknown };
const sockets = vi.hoisted(() => ({ options: [] as unknown[] }));

vi.mock("react-use-websocket", () => ({
  default: (_url: unknown, options: unknown) => {
    sockets.options.push(options);
    return { sendMessage: () => {}, readyState: 0, getWebSocket: () => null };
  },
  ReadyState: { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
}));
vi.mock("react-router-dom", () => ({ useParams: () => ({ gameId: "7" }) }));
vi.mock("@/hooks/useAuthenticatedWebSocket", () => ({
  useAuthenticatedWebSocket: () => ({ getUrl: null, protocols: [] }),
  useSocketReauth: () => {},
}));
vi.mock("@/features/matchmaking/hooks/useStartGame", () => ({ useStartGame: () => ({ startGame: () => {} }) }));
vi.mock("sonner", () => ({ toast: { error: () => {}, dismiss: () => {} } }));

const optionsOf = (useSocket: () => unknown) => {
  sockets.options = [];
  renderToStaticMarkup(
    createElement(() => {
      useSocket();
      return null;
    })
  );
  return sockets.options[0] as SocketOptions;
};

// Every frame is handled in onMessage: storing it as lastMessage too would
// re-render the page holding the socket once more per frame
describe.each([
  ["the game socket", () => useGameWebSocket()],
  ["the matchmaking socket", () => useMatchmaking({ time: 180, increment: 2 })],
])("%s", (_name, useSocket) => {
  it("handles frames in onMessage only", () => {
    const options = optionsOf(useSocket);
    expect(options.onMessage).toBeTypeOf("function");
    expect(options.filter?.({} as MessageEvent)).toBe(false);
    expect(options.disableJson).toBe(true);
  });
});
