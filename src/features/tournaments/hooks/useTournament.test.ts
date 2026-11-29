import { act, createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mountHook } from "@/hooks/testing/mountHook";
import { QKEY_TOURNAMENT } from "@/constants/queryKeys";
import type { Standing, Tournament, TournamentServerMessage, TournamentState } from "../types";

/** The lobby socket, as react-use-websocket hands it to the hook */
const socket = vi.hoisted(() => ({
  options: null as null | { onMessage: (event: { data: string }) => void },
}));
const navigate = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ getTournament: vi.fn(), getTournamentMine: vi.fn() }));

vi.mock("react-use-websocket", () => ({
  default: (_url: unknown, options: NonNullable<typeof socket.options>) => {
    socket.options = options;
    return { sendMessage: () => {}, readyState: 1 };
  },
  ReadyState: { UNINSTANTIATED: -1, CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("@/hooks/useAuthenticatedWebSocket", () => ({
  useAuthenticatedWebSocket: () => ({ getUrl: async () => "ws://test/tournament/3", protocols: [] }),
  useSocketReauth: () => {},
}));
// The viewer is player 2
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 2 }) }));
vi.mock("@/services/tournaments", () => api);

import { useTournament } from "./useTournament";

const tournament: Tournament = {
  id: 3,
  name: "Friday Blitz",
  format: "arena",
  time: 180,
  increment: 2,
  type: "blitz",
  rated: true,
  startsAt: "2026-11-20T18:00:00.000Z",
  endsAt: "2026-11-20T18:45:00.000Z",
  status: "running",
  maxPlayers: 100,
  playerCount: 30,
  createdBy: { id: 1, username: "anna" },
  winner: null,
};
const line = (userId: number, games: number): Standing => ({
  rank: userId,
  userId,
  username: `player${userId}`,
  avatarUrl: null,
  rating: 1500,
  provisional: false,
  score: 0,
  streak: 0,
  games,
  wins: 0,
  draws: 0,
  performance: 1500,
  sheet: "",
  status: "active",
});
/** The viewer is in the tournament, below the lines the lobby is sent, and free */
const lobby: TournamentState = {
  tournament,
  standings: [line(1, 3)],
  standingsTotal: 30,
  liveGames: [],
  me: line(2, 3),
  myGameId: null,
};
/** Someone scored; the viewer's own line changed too, so it is asked for */
const viewerChanged: TournamentServerMessage = {
  type: "standings",
  data: { standings: [line(1, 4)], standingsTotal: 30, liveGames: [], playerCount: 30, changed: [2] },
};

type Mine = Pick<TournamentState, "me" | "myGameId">;
const deferred = () => {
  let resolve!: (value: Mine) => void;
  const promise = new Promise<Mine>((r) => (resolve = r));
  return { promise, resolve };
};

const mount = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = (children: ReactNode) => createElement(QueryClientProvider, { client: queryClient }, children);
  const hook = mountHook(useTournament, 3, wrapper);
  const cached = () => queryClient.getQueryData<TournamentState>([QKEY_TOURNAMENT, 3]);
  return { hook, cached };
};
const receive = (message: TournamentServerMessage) =>
  act(() => socket.options!.onMessage({ data: JSON.stringify(message) }));
const settle = () => act(async () => {});

// The hook reads the page's path; left in place for the whole file, since
// the query cache still notifies (on a timer) after a test's last line
vi.stubGlobal("window", {
  addEventListener: () => {},
  removeEventListener: () => {},
  location: { pathname: "/tournaments/3" },
});

beforeEach(() => {
  navigate.mockReset();
  api.getTournamentMine.mockReset();
  // The lobby over HTTP hasn't answered yet: the socket is what there is
  api.getTournament.mockReset().mockReturnValue(new Promise(() => {}));
});
describe("useTournament: the viewer's next game", () => {
  it("opens a game announced before the lobby itself has arrived", () => {
    const { hook, cached } = mount();
    expect(cached()).toBeUndefined();
    receive({ type: "pairings", data: { games: [{ id: 14, whiteId: 5, blackId: 6 }, { id: 15, whiteId: 1, blackId: 2 }] } });
    expect(navigate).toHaveBeenCalledWith("/game/15", { replace: true });
    hook.unmount();
  });

  it("goes nowhere for other players' games", () => {
    const { hook } = mount();
    receive({ type: "pairings", data: { games: [{ id: 14, whiteId: 5, blackId: 6 }] } });
    expect(navigate).not.toHaveBeenCalled();
    hook.unmount();
  });
});

describe("useTournament: the viewer's own line", () => {
  it("keeps a game that started while the line was being fetched", async () => {
    const { hook, cached } = mount();
    receive({ type: "state", data: lobby });
    const answer = deferred();
    api.getTournamentMine.mockReturnValue(answer.promise);
    receive(viewerChanged);
    expect(api.getTournamentMine).toHaveBeenCalledOnce();

    receive({ type: "pairings", data: { games: [{ id: 15, whiteId: 1, blackId: 2 }] } });
    expect(cached()?.myGameId).toBe(15);
    // Read on the server before the pairing
    answer.resolve({ me: line(2, 4), myGameId: null });
    await settle();
    expect(cached()?.myGameId).toBe(15);
    hook.unmount();
  });

  it("keeps the later of two answers that arrive out of order", async () => {
    const { hook, cached } = mount();
    receive({ type: "state", data: lobby });
    const first = deferred();
    const second = deferred();
    api.getTournamentMine.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    receive(viewerChanged);
    receive(viewerChanged);
    expect(api.getTournamentMine).toHaveBeenCalledTimes(2);

    second.resolve({ me: line(2, 5), myGameId: null });
    await settle();
    first.resolve({ me: line(2, 4), myGameId: 9 });
    await settle();
    expect(cached()?.me?.games).toBe(5);
    expect(cached()?.myGameId).toBeNull();
    hook.unmount();
  });

  it("uses an answer nothing has overtaken", async () => {
    const { hook, cached } = mount();
    receive({ type: "state", data: lobby });
    api.getTournamentMine.mockResolvedValue({ me: line(2, 4), myGameId: null });
    receive(viewerChanged);
    await settle();
    expect(cached()?.me?.games).toBe(4);
    hook.unmount();
  });

  it("drops an answer that arrives after the lobby was left", async () => {
    const { hook, cached } = mount();
    receive({ type: "state", data: lobby });
    const answer = deferred();
    api.getTournamentMine.mockReturnValue(answer.promise);
    receive(viewerChanged);
    hook.unmount();
    answer.resolve({ me: line(2, 4), myGameId: 9 });
    await settle();
    expect(cached()?.me?.games).toBe(3);
    expect(cached()?.myGameId).toBeNull();
  });
});
