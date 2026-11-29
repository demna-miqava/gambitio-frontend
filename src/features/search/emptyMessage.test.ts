import { describe, expect, it } from "vitest";
import { emptyMessage } from "./emptyMessage";

const base = { query: "sicilian", searching: false, playersFailed: false, openingsFailed: false };

describe("emptyMessage", () => {
  it("says it is searching while an answer can still come", () => {
    expect(emptyMessage({ ...base, searching: true })).toBe("Searching…");
    expect(emptyMessage({ ...base, searching: true, openingsFailed: true })).toBe("Searching…");
  });

  it("stops searching when the opening table couldn't be loaded", () => {
    expect(emptyMessage({ ...base, openingsFailed: true })).toBe(
      "Couldn't search openings. Check your connection and try again."
    );
  });

  it("names the players' search when that failed", () => {
    expect(emptyMessage({ ...base, playersFailed: true, openingsFailed: true })).toBe(
      "Couldn't search players. Check your connection and try again."
    );
  });

  it("says nothing was found only when everything was searched", () => {
    expect(emptyMessage(base)).toBe("Nothing found for “sicilian”.");
  });
});
