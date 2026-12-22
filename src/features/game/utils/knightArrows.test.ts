import type { Api } from "@lichess-org/chessground/api";
import type { Color, Key } from "@lichess-org/chessground/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  attachKnightArrows,
  buildKnightArrowPath,
  isKnightMove,
  parseArrowKeys,
} from "./knightArrows";

const SQUARE_BOUNDS = { width: 640, height: 640 };

interface FakeSvgEl {
  tagName: string;
  attrs: Map<string, string>;
  children: FakeSvgEl[];
  parent: FakeSvgEl | null;
  attributes: Array<{ name: string; value: string }>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  appendChild(child: FakeSvgEl): FakeSvgEl;
  querySelector(selector: string): FakeSvgEl | null;
  querySelectorAll(selector: string): FakeSvgEl[];
  replaceWith(replacement: FakeSvgEl): void;
}

const createFakeEl = (tagName: string, attrs: Record<string, string> = {}): FakeSvgEl => {
  const attrMap = new Map(Object.entries(attrs));
  const el: FakeSvgEl = {
    tagName,
    attrs: attrMap,
    children: [],
    parent: null,
    get attributes() {
      return Array.from(attrMap.entries()).map(([name, value]) => ({ name, value }));
    },
    getAttribute(name) {
      return attrMap.get(name) ?? null;
    },
    setAttribute(name, value) {
      attrMap.set(name, String(value));
    },
    appendChild(child) {
      child.parent = el;
      el.children.push(child);
      return child;
    },
    querySelector(selector) {
      return el.querySelectorAll(selector)[0] ?? null;
    },
    querySelectorAll(selector) {
      const out: FakeSvgEl[] = [];
      const visit = (node: FakeSvgEl) => {
        for (const child of node.children) {
          if (child.tagName === selector) out.push(child);
          visit(child);
        }
      };
      visit(el);
      return out;
    },
    replaceWith(replacement) {
      if (!el.parent) return;
      const idx = el.parent.children.indexOf(el);
      if (idx === -1) return;
      replacement.parent = el.parent;
      el.parent.children[idx] = replacement;
      el.parent = null;
    },
  };
  return el;
};

const makeChessgroundLine = (
  orig: [number, number],
  dest: [number, number],
  margin: number,
  extra: Record<string, string> = {}
): FakeSvgEl => {
  const angle = Math.atan2(dest[1] - orig[1], dest[0] - orig[0]);
  return createFakeEl("line", {
    stroke: "#15781B",
    "stroke-width": String(10 / 64),
    "stroke-linecap": "round",
    "marker-end": "url(#arrowhead-g)",
    opacity: "1",
    x1: String(orig[0]),
    y1: String(orig[1]),
    x2: String(dest[0] - Math.cos(angle) * margin),
    y2: String(dest[1] - Math.sin(angle) * margin),
    ...extra,
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isKnightMove", () => {
  it("matches all eight knight jumps from a central square", () => {
    const jumps: Key[] = ["d6", "f6", "g5", "g3", "f2", "d2", "c3", "c5"];
    for (const dest of jumps) {
      expect(isKnightMove("e4", dest)).toBe(true);
    }
  });

  it("rejects straight, diagonal, same-square, off-board 'a0', and non-knight vectors", () => {
    const nonKnight: Key[] = ["e4", "e5", "e6", "f5", "g6", "h4", "b5", "g7", "a0"];
    for (const dest of nonKnight) {
      expect(isKnightMove("e4", dest)).toBe(false);
    }
    expect(isKnightMove("a0", "b2")).toBe(false);
    expect(isKnightMove("b2", "a0")).toBe(false);
  });
});

describe("parseArrowKeys", () => {
  it("extracts orig and dest from normal, active-drag, shortened, and zero-bounds hashes", () => {
    expect(parseArrowKeys("640,640,g1,f3,green")).toEqual(["g1", "f3"]);
    expect(parseArrowKeys("640,640,true,g1,f3,green")).toEqual(["g1", "f3"]);
    expect(parseArrowKeys("640,640,g1,f3,green,-")).toEqual(["g1", "f3"]);
    expect(parseArrowKeys("g1,f3,red,below")).toEqual(["g1", "f3"]);
  });

  it("returns null for circles and unrecognised hashes", () => {
    expect(parseArrowKeys("640,640,e4,green")).toBeNull();
    expect(parseArrowKeys("640,640,true,e4,green")).toBeNull();
    expect(parseArrowKeys("")).toBeNull();
  });
});

describe("buildKnightArrowPath", () => {
  it("draws the long vertical leg first and turns into the destination for g1 -> f3 (white)", () => {
    const m = 10 / 64;
    // g1 = (2.5, 3.5), g3 = (2.5, 1.5), f3 = (1.5, 1.5), end = (1.5 + m, 1.5)
    expect(buildKnightArrowPath("g1", "f3", "white", SQUARE_BOUNDS, m)).toBe(
      `M 2.5 3.5 L 2.5 1.5 L ${1.5 + m} 1.5`
    );
  });

  it("draws the long horizontal leg first and turns into the destination for e4 -> g5 (white)", () => {
    const m = 10 / 64;
    // e4 = (0.5, 0.5), g4 = (2.5, 0.5), g5 = (2.5, -0.5), end = (2.5, -0.5 + m)
    expect(buildKnightArrowPath("e4", "g5", "white", SQUARE_BOUNDS, m)).toBe(
      `M 0.5 0.5 L 2.5 0.5 L 2.5 ${-0.5 + m}`
    );
  });

  it("respects black board orientation", () => {
    const m = 10 / 64;
    // Black POV: g1 = (-2.5, -3.5), g3 = (-2.5, -1.5), f3 = (-1.5, -1.5), end = (-1.5 - m, -1.5)
    expect(buildKnightArrowPath("g1", "f3", "black", SQUARE_BOUNDS, m)).toBe(
      `M -2.5 -3.5 L -2.5 -1.5 L ${-1.5 - m} -1.5`
    );
  });
});

describe("attachKnightArrows", () => {
  const setupDom = (orientation: Color = "white") => {
    let observerCallback: (() => void) | null = null;
    const observe = vi.fn();
    const disconnect = vi.fn();
    const takeRecords = vi.fn(() => []);

    class FakeMutationObserver {
      constructor(cb: () => void) {
        observerCallback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      takeRecords = takeRecords;
    }

    vi.stubGlobal("MutationObserver", FakeMutationObserver);
    vi.stubGlobal("document", {
      createElementNS: (_ns: string, tag: string) => createFakeEl(tag),
    });

    const wrap = createFakeEl("div");
    const shapes = createFakeEl("svg");
    const shapesG = shapes.appendChild(createFakeEl("g"));
    const shapesBelow = createFakeEl("svg");
    shapesBelow.appendChild(createFakeEl("g"));

    const cg = {
      state: {
        orientation,
        drawable: { visible: true },
        dom: {
          bounds: () => SQUARE_BOUNDS,
          elements: { wrap, shapes, shapesBelow },
        },
      },
    } as unknown as Api;

    return {
      cg,
      shapesG,
      triggerMutation: () => observerCallback?.(),
      observe,
      disconnect,
      takeRecords,
    };
  };

  it("rewrites knight <line> arrows to L-shaped <path> elements and leaves straight arrows and circles alone", () => {
    const { cg, shapesG, takeRecords, disconnect } = setupDom("white");
    const m = 10 / 64;

    const knightGroup = shapesG.appendChild(createFakeEl("g", { cgHash: "640,640,g1,f3,green" }));
    knightGroup.appendChild(makeChessgroundLine([2.5, 3.5], [1.5, 1.5], m));

    const straightGroup = shapesG.appendChild(createFakeEl("g", { cgHash: "640,640,e2,e4,green" }));
    straightGroup.appendChild(makeChessgroundLine([0.5, 2.5], [0.5, 0.5], m));

    const circleGroup = shapesG.appendChild(createFakeEl("g", { cgHash: "640,640,e4,green" }));
    circleGroup.appendChild(createFakeEl("circle", { cx: "0.5", cy: "0.5" }));

    const detach = attachKnightArrows(cg);

    expect(knightGroup.children).toHaveLength(1);
    const path = knightGroup.children[0];
    expect(path.tagName).toBe("path");
    expect(path.getAttribute("d")).toBe(`M 2.5 3.5 L 2.5 1.5 L ${1.5 + m} 1.5`);
    expect(path.getAttribute("fill")).toBe("none");
    expect(path.getAttribute("stroke-linejoin")).toBe("round");
    expect(path.getAttribute("stroke")).toBe("#15781B");
    expect(path.getAttribute("marker-end")).toBe("url(#arrowhead-g)");
    expect(path.getAttribute("x1")).toBeNull();
    expect(path.getAttribute("x2")).toBeNull();

    expect(straightGroup.children[0].tagName).toBe("line");
    expect(circleGroup.children[0].tagName).toBe("circle");
    expect(takeRecords).toHaveBeenCalledTimes(1);

    detach();
    // Disconnects once during initial target binding and once on detach
    expect(disconnect).toHaveBeenCalledTimes(2);
  });

  it("observes wrap without subtree and rebinds to new SVG groups on board flip (redrawAll)", () => {
    const { cg, observe, triggerMutation } = setupDom("white");
    const m = 10 / 64;
    attachKnightArrows(cg);

    const wrap = cg.state.dom.elements.wrap;
    expect(observe).toHaveBeenCalledWith(wrap, { childList: true });
    expect(observe).not.toHaveBeenCalledWith(wrap, { childList: true, subtree: true });

    // Simulate Chessground's redrawAll() on board flip to black
    const flippedShapes = createFakeEl("svg");
    const flippedShapesG = flippedShapes.appendChild(createFakeEl("g"));
    const flippedBelow = createFakeEl("svg");
    const flippedBelowG = flippedBelow.appendChild(createFakeEl("g"));
    const knightGroup = flippedShapesG.appendChild(
      createFakeEl("g", { cgHash: "640,640,g1,f3,paleBlue" })
    );
    knightGroup.appendChild(makeChessgroundLine([-2.5, -3.5], [-1.5, -1.5], m));

    cg.state.orientation = "black";
    cg.state.dom.elements.shapes = flippedShapes as unknown as SVGElement;
    cg.state.dom.elements.shapesBelow = flippedBelow as unknown as SVGElement;

    observe.mockClear();
    triggerMutation();

    expect(observe).toHaveBeenCalledWith(wrap, { childList: true });
    expect(observe).toHaveBeenCalledWith(flippedShapesG, { childList: true, subtree: true });
    expect(observe).toHaveBeenCalledWith(flippedBelowG, { childList: true, subtree: true });
    expect(knightGroup.children[0].tagName).toBe("path");
    expect(knightGroup.children[0].getAttribute("d")).toBe(
      `M -2.5 -3.5 L -2.5 -1.5 L ${-1.5 - m} -1.5`
    );
  });

  it("preserves shortened margins when multiple arrows share a destination and rewrites dynamically added arrows", () => {
    const { cg, shapesG, triggerMutation } = setupDom("white");
    attachKnightArrows(cg);

    const shortMargin = 20 / 64;
    const knightGroup = shapesG.appendChild(createFakeEl("g", { cgHash: "640,640,e4,g5,red,-" }));
    knightGroup.appendChild(makeChessgroundLine([0.5, 0.5], [2.5, -0.5], shortMargin, { stroke: "#882020" }));

    triggerMutation();

    const path = knightGroup.children[0];
    expect(path.tagName).toBe("path");
    expect(path.getAttribute("stroke")).toBe("#882020");
    expect(path.getAttribute("d")).toBe(`M 0.5 0.5 L 2.5 0.5 L 2.5 ${-0.5 + shortMargin}`);
  });

  it("returns a no-op cleanup when drawable is not visible or board state is mocked", () => {
    expect(() => attachKnightArrows({} as Api)()).not.toThrow();
    expect(() =>
      attachKnightArrows({
        state: { drawable: { visible: false }, dom: { elements: { wrap: {} } } },
      } as unknown as Api)()
    ).not.toThrow();
  });
});
