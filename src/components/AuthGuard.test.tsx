import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import AuthGuard from "./AuthGuard";

const user = { isPending: false, isAuthenticated: false, hasProfile: false, isError: false, refetch: () => {} };
vi.mock("@/hooks/useUser", () => ({ useUser: () => user }));
const session = { hint: false };
vi.mock("@/utils/sessionHint", () => ({ mayBeSignedIn: () => session.hint }));

/**
 * Whether the guard shows the page at `path`. When it redirects instead it
 * renders a <Navigate>, which is nothing in a static render.
 */
const shows = (path: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AuthGuard>
        <p>the page</p>
      </AuthGuard>
    </MemoryRouter>
  ).includes("the page");

const SHARED = "/share/aB3dE6gH9jK2mN";

describe("AuthGuard", () => {
  beforeEach(() => {
    Object.assign(user, { isPending: false, isAuthenticated: false, hasProfile: false, isError: false });
    session.hint = false;
  });

  it("shows the landing page without waiting for Clerk", () => {
    // A first visit, or a search engine's crawler: nothing to wait for
    Object.assign(user, { isPending: true });
    expect(shows("/")).toBe(true);
    // Every other page still waits to learn who is asking
    expect(shows("/signin")).toBe(false);
    expect(shows("/home")).toBe(false);
    expect(shows(SHARED)).toBe(false);
  });

  it("shows the open tools without waiting for Clerk either", () => {
    Object.assign(user, { isPending: true });
    expect(shows("/editor")).toBe(true);
    expect(shows("/coordinates")).toBe(true);
    expect(shows("/endgames")).toBe(true);
    // Not what they lead to: playing an exercise or analysing needs an account
    expect(shows("/endgames/queen-mate")).toBe(false);
    expect(shows("/analysis")).toBe(false);
    // A browser that looks signed in waits for the tool inside the app
    session.hint = true;
    expect(shows("/editor")).toBe(false);
  });

  it("opens the tools to someone who isn't signed in, and keeps a signed-in user on them", () => {
    expect(shows("/editor")).toBe(true);
    expect(shows("/Coordinates/")).toBe(true);
    expect(shows("/endgames")).toBe(true);
    expect(shows("/endgames/queen-mate")).toBe(false);
    expect(shows("/analysis")).toBe(false);
    expect(shows("/play-bots")).toBe(false);
    Object.assign(user, { isAuthenticated: true, hasProfile: true });
    expect(shows("/editor")).toBe(true);
    expect(shows("/endgames")).toBe(true);
  });

  it("keeps the loader on the landing page for a browser that looks signed in", () => {
    // They are about to be sent home; no flash of the landing page first
    Object.assign(user, { isPending: true });
    session.hint = true;
    expect(shows("/")).toBe(false);
  });

  it("shows a shared game to someone who isn't signed in", () => {
    expect(shows(SHARED)).toBe(true);
  });

  it("keeps a signed-in user on a shared game instead of sending them home", () => {
    Object.assign(user, { isAuthenticated: true, hasProfile: true });
    expect(shows(SHARED)).toBe(true);
    // Unlike the sign-in pages, which a signed-in user is sent away from
    expect(shows("/signin")).toBe(false);
    expect(shows("/")).toBe(false);
  });

  it("sends someone who signed up from a shared game to profile setup first", () => {
    Object.assign(user, { isAuthenticated: true, hasProfile: false });
    expect(shows(SHARED)).toBe(false);
    expect(shows("/profile-setup")).toBe(true);
  });

  it("still asks for sign-in everywhere else", () => {
    expect(shows("/archive/12")).toBe(false);
    expect(shows("/home")).toBe(false);
    // Only the share page itself is open, not paths around it
    expect(shows("/share")).toBe(false);
    expect(shows(`${SHARED}/extra`)).toBe(false);
    expect(shows("/")).toBe(true);
    expect(shows("/signin")).toBe(true);
  });

  it("matches the sign-in pages as the router does", () => {
    expect(shows("/signin/")).toBe(true);
    expect(shows("/SignUp")).toBe(true);
    // A signed-in user is sent away from those spellings too
    Object.assign(user, { isAuthenticated: true, hasProfile: true });
    expect(shows("/SIGNIN/")).toBe(false);
  });
});
