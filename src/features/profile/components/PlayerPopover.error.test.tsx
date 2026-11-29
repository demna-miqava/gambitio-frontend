import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QKEY_BLOCKED_USERS, QKEY_HEAD_TO_HEAD } from "@/constants/queryKeys";
import { PlayerCard } from "./PlayerPopover";

// The viewer is player 1
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1, image: "" }) }));
vi.mock("../hooks/useFriendship", () => ({ useFriendship: () => ({ kind: "error", retry: () => {} }) }));

const render = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData([QKEY_BLOCKED_USERS], []);
  queryClient.setQueryData([QKEY_HEAD_TO_HEAD, 2], {
    opponent: { id: 2, username: "bob", avatarUrl: null },
    wins: 0,
    draws: 0,
    losses: 0,
    series: { won: 0, lost: 0, drawn: 0, active: 0 },
    recentGames: [],
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PlayerCard player={{ id: 2, username: "bob" }} showRatings profileInNewTab={false} />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe("PlayerCard when the friendship couldn't be loaded", () => {
  it("says so with a Retry, instead of offering Add friend", () => {
    const html = render();
    expect(html).toContain("Couldn&#x27;t check if you&#x27;re friends.");
    expect(html).toContain("Retry");
    expect(html).not.toContain("Add friend");
    // The profile link is still there
    expect(html).toContain('href="/profile/2"');
  });

  it("names its record heading with an id of its own", () => {
    const html = render();
    expect(html).not.toContain('id="player-popover-record"');
    const [, id] = html.match(/<section[^>]*aria-labelledby="([^"]+)"/) ?? [];
    expect(id).toBeTruthy();
    expect(html).toContain(`<h3 id="${id}"`);
  });
});
