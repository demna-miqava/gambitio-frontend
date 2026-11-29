import { describe, expect, it } from "vitest";
import { mergeHistory } from "./spectatorChat";

const msg = (id: number, at: number) => ({ id: String(id), userId: 1, username: "u1", text: `m${id}`, at });

describe("merging the server's latest messages into the spectator chat", () => {
  it("keeps messages written in the same millisecond as the page's first and last", () => {
    // 3 was written in the same millisecond as 4, the first of the server's
    // page; 7 arrived live, in the same millisecond as the page's last
    const shown = [msg(2, 90), msg(3, 100), msg(4, 100), msg(7, 200)];
    const merged = mergeHistory(shown, [msg(4, 100), msg(5, 150), msg(6, 200)]);
    expect(merged.map((m) => m.id)).toEqual(["2", "3", "4", "5", "6", "7"]);
  });

  it("orders by id, also across a change in the number of digits", () => {
    const merged = mergeHistory([msg(9, 100), msg(12, 100)], [msg(10, 100), msg(11, 100)]);
    expect(merged.map((m) => m.id)).toEqual(["9", "10", "11", "12"]);
  });
});
