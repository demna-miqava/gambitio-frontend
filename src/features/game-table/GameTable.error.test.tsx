import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

const games = vi.hoisted(() => ({ isError: false }));
vi.mock("./hooks/useUserGames", () => ({
  useUserGames: () => ({
    games: [],
    data: undefined,
    isPending: false,
    isError: games.isError,
    refetch: () => {},
    isPlaceholderData: false,
    page: 1,
    setPage: () => {},
    pagination: undefined,
    filters: {},
    activeFilters: 0,
    setFilter: () => {},
    clearFilters: () => {},
  }),
}));
// The table itself is beside the point: only what it is given for "no rows"
vi.mock("./DataTable", () => ({ DataTable: ({ emptyState }: { emptyState: ReactNode }) => <>{emptyState}</> }));
vi.mock("@/hooks/useProfileUserId", () => ({ useProfileUserId: () => 1 }));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ id: 1 }) }));

import { GameTable } from "./GameTable";

const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <GameTable variant="preview" />
    </MemoryRouter>
  );

describe("GameTable with no games to show", () => {
  it("says the list couldn't be loaded, not that there are no games", () => {
    games.isError = true;
    const html = render();
    expect(html).toContain("Couldn&#x27;t load the games");
    expect(html).toContain("Try again");
    expect(html).not.toContain("No games yet");
  });

  it("says there are none when the list loaded empty", () => {
    games.isError = false;
    const html = render();
    expect(html).toContain("No games yet");
    expect(html).not.toContain("Couldn&#x27;t load the games");
  });
});
