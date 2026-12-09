import { describe, expect, it } from "vitest";
import {
  ArchiveGame,
  CurrentGame,
  Home,
  IntroPage,
  Profile,
  ProfileGames,
  ProfileOverview,
  PuzzleModePage,
  SharedGame,
  StudyRoom,
  Tournament,
  Tournaments,
  isConstrainedConnection,
  pagesForPath,
  pagesToPreload,
  preloadPathFor,
} from "./pages";

describe("pagesForPath", () => {
  it("finds the page each route renders", () => {
    expect(pagesForPath("/")).toEqual([IntroPage]);
    expect(pagesForPath("/home")).toEqual([Home]);
    expect(pagesForPath("/game/12")).toEqual([CurrentGame]);
    expect(pagesForPath("/archive/12")).toEqual([ArchiveGame]);
    expect(pagesForPath("/puzzles/rush")).toEqual([PuzzleModePage]);
    expect(pagesForPath("/study/3")).toEqual([StudyRoom]);
    expect(pagesForPath("/tournaments")).toEqual([Tournaments]);
    expect(pagesForPath("/tournaments/9")).toEqual([Tournament]);
    expect(pagesForPath("/share/aB3dE6gH9jK2mN")).toEqual([SharedGame]);
  });

  it("includes the profile shell with its tab", () => {
    expect(pagesForPath("/profile/3")).toEqual([Profile, ProfileOverview]);
    expect(pagesForPath("/profile/3/games")).toEqual([Profile, ProfileGames]);
  });

  it("finds nothing for unknown paths", () => {
    expect(pagesForPath("/nope")).toEqual([]);
    expect(pagesForPath("/game/12/extra")).toEqual([]);
  });
});

describe("preloadPathFor", () => {
  it("preloads /home when a signed-in browser opens the landing or auth pages", () => {
    expect(preloadPathFor("/", "", true)).toBe("/home");
    expect(preloadPathFor("/signin", "", true)).toBe("/home");
    expect(preloadPathFor("/signup/", "", true)).toBe("/home");
  });

  it("follows a safe redirect_url when signed in", () => {
    expect(preloadPathFor("/", "?redirect_url=%2Fgame%2F42%3Ftab%3Dchat", true)).toBe("/game/42");
    expect(preloadPathFor("/signin", "?redirect_url=https://evil.test/", true)).toBe("/home");
  });

  it("leaves the path alone for signed-out visitors and in-app pages", () => {
    expect(preloadPathFor("/", "", false)).toBe("/");
    expect(preloadPathFor("/signin", "", false)).toBe("/signin");
    expect(preloadPathFor("/game/12", "", true)).toBe("/game/12");
    expect(preloadPathFor("/editor", "", true)).toBe("/editor");
  });
});

describe("pagesToPreload", () => {
  it("fetches where a signed-in browser is headed, and the page it opened too", () => {
    // The hint can be wrong (a session that ran out, a profile not set up
    // yet): the page asked for is then the one shown, and must not wait
    expect(pagesToPreload("/", "", true)).toEqual([Home, IntroPage]);
    expect(pagesToPreload("/signin", "?redirect_url=%2Fgame%2F42", true)).toEqual([
      CurrentGame,
      ...pagesForPath("/signin"),
    ]);
  });

  it("fetches only the page itself otherwise", () => {
    expect(pagesToPreload("/", "", false)).toEqual([IntroPage]);
    expect(pagesToPreload("/game/12", "", true)).toEqual([CurrentGame]);
    expect(pagesToPreload("/home", "", true)).toEqual([Home]);
  });
});

describe("isConstrainedConnection", () => {
  it("is true with data saver or on 2G/3G", () => {
    expect(isConstrainedConnection({ saveData: true, effectiveType: "4g" })).toBe(true);
    expect(isConstrainedConnection({ effectiveType: "3g" })).toBe(true);
    expect(isConstrainedConnection({ effectiveType: "2g" })).toBe(true);
    expect(isConstrainedConnection({ effectiveType: "slow-2g" })).toBe(true);
  });

  it("is false on fast connections or without the API", () => {
    expect(isConstrainedConnection({ effectiveType: "4g" })).toBe(false);
    expect(isConstrainedConnection({})).toBe(false);
    expect(isConstrainedConnection(undefined)).toBe(false);
  });
});
