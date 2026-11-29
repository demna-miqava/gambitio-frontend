import { describe, expect, it } from "vitest";
import { parsePgn } from "./pgn";

const read = (pgn: string) => {
  const { headers, root } = parsePgn(pgn);
  const sans: string[] = [];
  for (let node = root.children[0]; node; node = node.children[0]) sans.push(node.move!.san);
  return { headers, line: sans.join(" ") };
};

const FIRST = `[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 1-0`;
const SECOND = `[White "Cy"]\n[Black "Dee"]\n[Result "0-1"]\n\n1. d4 d5 0-1`;

describe("a text with more than one game", () => {
  it("is read as its first game: that game's players and moves only", () => {
    expect(read(`${FIRST}\n\n${SECOND}\n`)).toEqual({
      headers: { White: "Ann", Black: "Bob", Result: "1-0" },
      line: "e4 e5 Nf3",
    });
  });

  it("ends the first game at its result when the games have no headers", () => {
    expect(read("1. e4 e5 2. Nf3 * 1. d4 d5 *").line).toBe("e4 e5 Nf3");
    expect(read("1. e4 e5 1/2-1/2\n\n1. e4 c5 1-0").line).toBe("e4 e5");
  });

  it("ends the first game at the next one's headers when it has no result", () => {
    expect(read(`[White "Ann"]\n\n1. e4 e5\n\n${SECOND}`)).toEqual({ headers: { White: "Ann" }, line: "e4 e5" });
    // Nor does a first game without headers take the second one's
    expect(read(`1. e4 e5\n\n${SECOND}`)).toEqual({ headers: {}, line: "e4 e5" });
  });

  it("still reads one game whole: a result inside a variation, comments before and between its headers", () => {
    expect(read("1. e4 e5 (1... c5 2. Nf3 1-0) 2. Nf3 Nc6 *").line).toBe("e4 e5 Nf3 Nc6");
    expect(read(`; from my club's database\n[White "Ann"]\n{ round 3 }\n[Black "Bob"]\n\n1. e4 e5`)).toEqual({
      headers: { White: "Ann", Black: "Bob" },
      line: "e4 e5",
    });
    // A line in a comment that looks like a header doesn't cut the game short
    expect(read(`[White "Ann"]\n\n1. e4 {see\n[Event "the 1851 game"]\n} e5{\n[Site "London"]\n} 2. Nf3`).line).toBe(
      "e4 e5 Nf3"
    );
  });
});

describe("castling written with zeros", () => {
  it("is read as castling, on either side and with annotations", () => {
    expect(read("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 Nf6 5. d3 0-0").line).toBe("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O");
    expect(read("1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.0-0 Nf6 5.d3 0-0 1-0").line).toBe("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O");
    expect(read("1. d4 d5 2. Nc3 Nc6 3. Bf4 Bf5 4. Qd2 Qd7 5. 0-0-0! 0-0-0 *").line).toBe(
      "d4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O"
    );
  });
});
