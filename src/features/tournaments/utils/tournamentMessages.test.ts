import { describe, expect, it } from "vitest";
import { keepsTicking } from "../hooks/useNow";
import type { Tournament } from "../types";
import { applyTournamentMessage, countdownEnd } from "./tournamentFormat";

const pairings = {
  type: "pairings" as const,
  data: { games: [{ id: 14, whiteId: 5, blackId: 6 }, { id: 15, whiteId: 1, blackId: 2 }] },
};

describe("pairings that arrive before the lobby", () => {
  it("still find the viewer's game, by who the viewer is", () => {
    expect(applyTournamentMessage(undefined, pairings, 2)).toEqual({
      state: undefined,
      stale: false,
      pairedGameId: 15,
    });
  });

  it("find nothing for someone who isn't in a game, or isn't known", () => {
    expect(applyTournamentMessage(undefined, pairings, 9)).toEqual({ state: undefined, stale: false });
    expect(applyTournamentMessage(undefined, pairings)).toEqual({ state: undefined, stale: false });
  });
});

describe("countdownEnd", () => {
  const START = Date.parse("2026-11-20T18:00:00Z");
  const times: Pick<Tournament, "startsAt" | "endsAt"> = {
    startsAt: new Date(START).toISOString(),
    endsAt: new Date(START + 45 * 60_000).toISOString(),
  };

  it("is the start while scheduled, then the end", () => {
    expect(countdownEnd({ ...times, status: "scheduled" })).toBe(START);
    expect(countdownEnd({ ...times, status: "running" })).toBe(START + 45 * 60_000);
  });

  it("stops a clock that has nothing left to count", () => {
    const scheduled = { ...times, status: "scheduled" as const };
    expect(keepsTicking(START - 1_000, countdownEnd(scheduled))).toBe(true);
    // Waiting for a second player: "Any moment" doesn't change by the second
    expect(keepsTicking(START + 1_000, countdownEnd(scheduled))).toBe(false);
    // Once it runs, the clock counts again, to the end
    expect(keepsTicking(START + 1_000, countdownEnd({ ...times, status: "running" }))).toBe(true);
  });
});
