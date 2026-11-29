import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/hooks/testing/mountHook";
import type { StudyNode, StudyServerMessage } from "../types";

const OPEN = 1;
const CLOSED = 3;

/** The room's socket, as react-use-websocket hands it to the hook */
const socket = vi.hoisted(() => ({
  options: null as null | {
    onMessage: (event: { data: string }) => void;
    onOpen: () => void;
    filter?: () => boolean;
    disableJson?: boolean;
  },
  sendMessage: vi.fn(),
  readyState: 1,
}));

vi.mock("react-use-websocket", () => ({
  default: (_url: unknown, options: NonNullable<typeof socket.options>) => {
    socket.options = options;
    return {
      sendMessage: socket.sendMessage,
      readyState: socket.readyState,
      getWebSocket: () => ({ readyState: socket.readyState }),
    };
  },
  ReadyState: { UNINSTANTIATED: -1, CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => () => {} }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: async () => {} }) }));
vi.mock("@/hooks/useAuthenticatedWebSocket", () => ({
  useAuthenticatedWebSocket: () => ({ getUrl: async () => "ws://test/study/9", protocols: [] }),
  useSocketReauth: () => {},
}));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));
vi.mock("sonner", () => ({ toast: { info: () => {}, error: () => {} } }));

import { useStudyRoom } from "./useStudyRoom";

const node = (id: string, parentId: string | null, children: string[] = []): StudyNode => ({
  id,
  parentId,
  san: parentId ? "e4" : null,
  uci: parentId ? "e2e4" : null,
  fen: `fen-${id}`,
  ply: parentId ? 1 : 0,
  children,
  comment: "",
  shapes: [],
});

const roomState: StudyServerMessage = {
  type: "study_state",
  room: { id: 9, name: "Room", ownerId: 1, createdAt: "", updatedAt: "", version: 4 },
  state: { nodes: { root: node("root", null, ["n1"]), n1: node("n1", "root") }, cursor: "root", nextId: 2 },
  members: [],
  present: [1],
};

const receive = (message: StudyServerMessage) =>
  act(() => socket.options!.onMessage({ data: JSON.stringify(message) }));

const sent = () => socket.sendMessage.mock.calls.map(([text, keep]) => [JSON.parse(text as string), keep]);

beforeEach(() => {
  socket.sendMessage.mockReset();
  socket.readyState = OPEN;
});

describe("useStudyRoom while disconnected", () => {
  it("sends nothing and keeps nothing for the reconnect", () => {
    const room = mountHook(useStudyRoom, 9);
    receive(roomState);
    socket.readyState = CLOSED;

    expect(room.result.current.send({ type: "move", nodeId: "root", uci: "d2d4" })).toBe(false);
    expect(room.result.current.send({ type: "delete", nodeId: "n1" })).toBe(false);
    act(() => room.result.current.goTo("n1"));
    act(() => room.result.current.sendChat("hello"));
    act(() => room.result.current.syncGame());
    expect(socket.sendMessage).not.toHaveBeenCalled();
    room.unmount();
  });

  it("still lets the moves be looked through on this screen", () => {
    const room = mountHook(useStudyRoom, 9);
    receive(roomState);
    socket.readyState = CLOSED;
    act(() => room.result.current.goTo("n1"));
    expect(room.result.current.snapshot?.state.cursor).toBe("n1");

    // The reconnect brings the room as it is now
    socket.readyState = OPEN;
    act(() => socket.options!.onOpen());
    receive(roomState);
    expect(room.result.current.snapshot?.state.cursor).toBe("root");
    expect(socket.sendMessage).not.toHaveBeenCalled();
    room.unmount();
  });

  it("asks for the room again after a sync that couldn't be sent", () => {
    const room = mountHook(useStudyRoom, 9);
    receive(roomState);
    socket.readyState = CLOSED;
    // A change two versions on: the room is behind and wants a sync
    receive({ type: "cursor", cursor: "n1", version: 6, by: 2 });
    expect(socket.sendMessage).not.toHaveBeenCalled();

    socket.readyState = OPEN;
    receive({ type: "cursor", cursor: "n1", version: 7, by: 2 });
    expect(sent()).toEqual([[{ type: "sync" }, false]]);
    room.unmount();
  });
});

describe("useStudyRoom while connected", () => {
  it("sends at once, never queued", () => {
    const room = mountHook(useStudyRoom, 9);
    receive(roomState);
    expect(room.result.current.send({ type: "move", nodeId: "root", uci: "d2d4" })).toBe(true);
    act(() => room.result.current.goTo("n1"));
    expect(sent()).toEqual([
      [{ type: "move", nodeId: "root", uci: "d2d4" }, false],
      [{ type: "goto", nodeId: "n1" }, false],
    ]);
    room.unmount();
  });

  it("reads frames in onMessage only", () => {
    const room = mountHook(useStudyRoom, 9);
    expect(socket.options!.filter?.()).toBe(false);
    expect(socket.options!.disableJson).toBe(true);
    receive(roomState);
    expect(room.result.current.status).toBe("ready");
    room.unmount();
  });
});
