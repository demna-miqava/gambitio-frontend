import { describe, expect, it } from "vitest";
import { mayBeSignedIn } from "./sessionHint";

describe("mayBeSignedIn", () => {
  it("is false for a browser Clerk has never signed in", () => {
    expect(mayBeSignedIn("")).toBe(false);
    expect(mayBeSignedIn("theme=dark; palette=green")).toBe(false);
  });

  it("is false once Clerk has signed the browser out", () => {
    expect(mayBeSignedIn("__client_uat=0; __client_uat_aB3dE6gH=0")).toBe(false);
  });

  it("is true while Clerk's cookie holds a sign-in time", () => {
    expect(mayBeSignedIn("__client_uat=1796659295")).toBe(true);
    expect(mayBeSignedIn("theme=dark;__client_uat=0; __client_uat_aB3dE6gH=1796659295")).toBe(true);
  });

  it("only reads Clerk's own cookie", () => {
    expect(mayBeSignedIn("my__client_uat=1796659295; other=__client_uat=1")).toBe(false);
  });

  it("is false where there are no cookies to read", () => {
    // The tests run without a document, like a server render
    expect(mayBeSignedIn()).toBe(false);
  });
});
