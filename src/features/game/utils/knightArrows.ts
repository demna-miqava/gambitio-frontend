import type { Api } from "@lichess-org/chessground/api";
import type { Color, Key } from "@lichess-org/chessground/types";

const SVG_NS = "http://www.w3.org/2000/svg";
const SQUARE_RE = /^[a-h][1-8]$/;
const LINE_GEOMETRY_ATTRS = new Set(["x1", "y1", "x2", "y2"]);

/** Whether the vector from `orig` to `dest` is a knight's L-jump (2×1 or 1×2). */
export const isKnightMove = (orig: Key, dest: Key): boolean => {
  if (!SQUARE_RE.test(orig) || !SQUARE_RE.test(dest)) return false;
  const df = Math.abs(dest.charCodeAt(0) - orig.charCodeAt(0));
  const dr = Math.abs(Number(dest[1]) - Number(orig[1]));
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
};

/**
 * Extracts `[orig, dest]` from a Chessground shape's `cgHash` attribute.
 * Returns null for circles (only `orig`, no `dest`) or unrecognised hashes.
 */
export const parseArrowKeys = (cgHash: string): [Key, Key] | null => {
  const parts = cgHash.split(",");
  for (let i = 0; i < parts.length; i++) {
    if (SQUARE_RE.test(parts[i])) {
      const next = parts[i + 1];
      return next && SQUARE_RE.test(next) ? [parts[i] as Key, next as Key] : null;
    }
  }
  return null;
};

const squareCenter = (
  key: Key,
  orientation: Color,
  bounds: { width: number; height: number }
): [number, number] => {
  const file = key.charCodeAt(0) - 97;
  const rank = Number(key[1]) - 1;
  const col = orientation === "white" ? file : 7 - file;
  const row = orientation === "white" ? rank : 7 - rank;
  const xScale = Math.min(1, bounds.width / bounds.height);
  const yScale = Math.min(1, bounds.height / bounds.width);
  return [(col - 3.5) * xScale, (3.5 - row) * yScale];
};

/**
 * Builds the SVG `d` path for an L-shaped knight arrow in Chessground's
 * `-4 -4 8 8` viewBox: two squares along the long axis, a 90° bend, then one
 * square into `dest` shortened by `margin` so the arrowhead lands on center.
 */
export const buildKnightArrowPath = (
  orig: Key,
  dest: Key,
  orientation: Color,
  bounds: { width: number; height: number },
  margin: number
): string => {
  const from = squareCenter(orig, orientation, bounds);
  const to = squareCenter(dest, orientation, bounds);
  const horizontalFirst = Math.abs(dest.charCodeAt(0) - orig.charCodeAt(0)) === 2;
  const elbow: [number, number] = horizontalFirst ? [to[0], from[1]] : [from[0], to[1]];

  const sx = to[0] - elbow[0];
  const sy = to[1] - elbow[1];
  const segLen = Math.hypot(sx, sy);
  const endX = segLen > 0 ? to[0] - (sx / segLen) * margin : to[0];
  const endY = segLen > 0 ? to[1] - (sy / segLen) * margin : to[1];

  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  return `M ${round(from[0])} ${round(from[1])} L ${round(elbow[0])} ${round(elbow[1])} L ${round(endX)} ${round(endY)}`;
};

const convertLineToKnightPath = (
  line: SVGLineElement,
  orig: Key,
  dest: Key,
  orientation: Color,
  bounds: { width: number; height: number }
): boolean => {
  if (bounds.width <= 0 || bounds.height <= 0) return false;
  const x2 = Number(line.getAttribute("x2"));
  const y2 = Number(line.getAttribute("y2"));
  if (!Number.isFinite(x2) || !Number.isFinite(y2)) return false;

  const to = squareCenter(dest, orientation, bounds);
  const margin = Math.hypot(to[0] - x2, to[1] - y2);
  if (!Number.isFinite(margin)) return false;

  const path = document.createElementNS(SVG_NS, "path");
  for (const attr of Array.from(line.attributes)) {
    if (!LINE_GEOMETRY_ATTRS.has(attr.name)) {
      path.setAttribute(attr.name, attr.value);
    }
  }
  path.setAttribute("d", buildKnightArrowPath(orig, dest, orientation, bounds, margin));
  path.setAttribute("fill", "none");
  path.setAttribute("stroke-linejoin", "round");
  line.replaceWith(path);
  return true;
};

/**
 * Replaces Chessground's straight `<line>` arrows with L-shaped `<path>` arrows
 * whenever an arrow connects two squares a knight's move apart.
 *
 * Works for user-drawn arrows (including live drag preview), programmatically
 * set shapes/autoShapes, shortened multi-target arrows, hilite modifiers, and
 * board flips (`redrawAll`). Keeps Chessground's `<g cgHash>` wrapper intact so
 * its SVG diffing continues to add/remove shapes normally.
 *
 * Returns a function that stops observing the board.
 */
export const attachKnightArrows = (cg: Api): (() => void) => {
  const wrap = cg?.state?.dom?.elements?.wrap;
  if (!wrap || !cg.state.drawable?.visible) return () => {};

  let initialized = false;
  let observedGroups: Element[] = [];

  const getShapeGroups = (): Element[] => {
    const { shapes, shapesBelow } = cg.state.dom.elements;
    return [shapes?.querySelector("g"), shapesBelow?.querySelector("g")].filter(
      (g): g is SVGGElement => Boolean(g)
    );
  };

  const syncObserved = (groups: Element[]) => {
    if (
      initialized &&
      groups.length === observedGroups.length &&
      groups.every((g, i) => g === observedGroups[i])
    ) {
      return;
    }
    initialized = true;
    observer.disconnect();
    // Direct childList on wrap catches redrawAll() (board flip) without firing on cg-board updates
    observer.observe(wrap, { childList: true });
    for (const group of groups) {
      observer.observe(group, { childList: true, subtree: true });
    }
    observedGroups = groups;
  };

  const rewrite = () => {
    const groups = getShapeGroups();
    syncObserved(groups);
    if (groups.length === 0) return;

    const rect = cg.state.dom.bounds();
    const { orientation } = cg.state;
    let mutated = false;

    for (const group of groups) {
      for (const child of Array.from(group.children)) {
        const hash = child.getAttribute("cgHash");
        if (!hash) continue;
        const lines = child.querySelectorAll("line");
        if (lines.length === 0) continue;
        const keys = parseArrowKeys(hash);
        if (!keys || !isKnightMove(keys[0], keys[1])) continue;
        for (const line of Array.from(lines)) {
          if (convertLineToKnightPath(line, keys[0], keys[1], orientation, rect)) {
            mutated = true;
          }
        }
      }
    }

    if (mutated) observer.takeRecords();
  };

  const observer = new MutationObserver(rewrite);
  rewrite();

  return () => {
    observer.disconnect();
    observedGroups = [];
  };
};
