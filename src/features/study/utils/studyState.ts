import { DEFAULT_POSITION, type Square } from "chess.js";
import { isAxiosError } from "axios";
import type { AnalysisNode } from "@/features/archive-game/types/analysis.types";
import { appendMessage } from "@/features/game-chat/utils/chat";
import {
  STUDY_BRUSHES,
  STUDY_ROOT_ID,
  type StudyBrush,
  type StudyChatState,
  type StudyNode,
  type StudyRoomSnapshot,
  type StudyServerMessage,
  type StudyShape,
  type StudyState,
} from "../types";

/**
 * Pure helpers for a study room on the client: applying what the socket
 * sends, walking the tree, and exporting it.
 */

export interface AppliedMessage {
  snapshot: StudyRoomSnapshot | null;
  /** An update was missed: ask the server for the whole room ("sync") */
  needsSync: boolean;
}

/**
 * Applies a socket message to the room. Changes to the analysis carry the
 * room's new version: one that doesn't follow on from ours means we missed
 * something, so we ask for the whole room again. Old or repeated versions
 * are ignored.
 */
export function applyStudyMessage(
  snapshot: StudyRoomSnapshot | null,
  message: StudyServerMessage
): AppliedMessage {
  const keep = { snapshot, needsSync: false };
  switch (message.type) {
    case "study_state": {
      const { room, state, members, present } = message;
      return { snapshot: { room, state, members, present }, needsSync: false };
    }
    case "game_line":
    case "cursor":
    case "node":
    case "node_added":
    case "node_deleted":
    case "children": {
      if (!snapshot) return { snapshot, needsSync: true };
      if (message.version <= snapshot.room.version) return keep;
      if (message.version !== snapshot.room.version + 1) return { snapshot, needsSync: true };
      const state = applyChange(snapshot.state, message);
      // A change to a node we don't have means our tree is behind
      if (!state || !Object.hasOwn(state.nodes, state.cursor)) return { snapshot, needsSync: true };
      return {
        snapshot: { ...snapshot, room: { ...snapshot.room, version: message.version }, state },
        needsSync: false,
      };
    }
    case "presence":
      return snapshot ? { snapshot: { ...snapshot, present: message.userIds }, needsSync: false } : keep;
    case "members":
      return snapshot ? { snapshot: { ...snapshot, members: message.members }, needsSync: false } : keep;
    case "room_renamed":
      return snapshot
        ? { snapshot: { ...snapshot, room: { ...snapshot.room, name: message.name } }, needsSync: false }
        : keep;
    default:
      return keep;
  }
}

/** One versioned change to the analysis; null when it doesn't fit our tree. */
function applyChange(
  state: StudyState,
  message: Extract<StudyServerMessage, { version: number }>
): StudyState | null {
  switch (message.type) {
    case "cursor":
      return { ...state, cursor: message.cursor };
    case "game_line": {
      const nodes = { ...state.nodes };
      let added = 0;
      for (const node of message.nodes) {
        if (!Object.hasOwn(nodes, node.id)) added++;
        nodes[node.id] = node;
      }
      // Every node of the line must be in our tree now
      if (!message.game.line.every((id) => Object.hasOwn(nodes, id))) return null;
      return { ...state, nodes, game: message.game, cursor: message.cursor, nextId: state.nextId + added };
    }
    case "node":
      return { ...state, nodes: { ...state.nodes, [message.node.id]: message.node } };
    case "node_added": {
      const { node } = message;
      const parent = node.parentId !== null ? nodeOf(state, node.parentId) : undefined;
      if (!parent) return null;
      return {
        ...state,
        nodes: {
          ...state.nodes,
          [node.id]: node,
          [parent.id]: { ...parent, children: [...parent.children.filter((id) => id !== node.id), node.id] },
        },
        cursor: message.cursor,
        nextId: state.nextId + 1,
      };
    }
    case "node_deleted": {
      const parent = nodeOf(state, message.parentId);
      if (!parent || !nodeOf(state, message.nodeId)) return null;
      const removed = new Set([message.nodeId]);
      for (const id of removed) for (const child of nodeOf(state, id)?.children ?? []) removed.add(child);
      const nodes = Object.fromEntries(Object.entries(state.nodes).filter(([id]) => !removed.has(id)));
      nodes[parent.id] = { ...parent, children: parent.children.filter((id) => id !== message.nodeId) };
      // After the game, its moves can be deleted: the line ends before them
      // (as the server's does), so it never names a node we no longer have
      const game = state.game && state.game.line.some((id) => removed.has(id))
        ? { ...state.game, line: state.game.line.filter((id) => !removed.has(id)) }
        : state.game;
      return { ...state, nodes, cursor: message.cursor, ...(game && { game }) };
    }
    case "children": {
      const parent = nodeOf(state, message.parentId);
      // The same children, in a new order
      if (
        !parent ||
        message.children.length !== parent.children.length ||
        !message.children.every((id) => parent.children.includes(id))
      ) {
        return null;
      }
      return { ...state, nodes: { ...state.nodes, [parent.id]: { ...parent, children: message.children } } };
    }
  }
}

/** Room chat kept in memory (the server sends the last 50 on connect) */
export const MAX_CHAT_MESSAGES = 200;

/**
 * The room's chat after a socket message: the chat the room's state brings
 * (none when this member has no chat), plus each new message once. Null:
 * no chat panel at all.
 */
export function applyStudyChat(
  chat: StudyChatState | null,
  message: StudyServerMessage
): StudyChatState | null {
  switch (message.type) {
    case "study_state":
      // Chat turned off in their own settings: no panel, as with no chat here
      return message.chat && message.chat.reason !== "off_by_you" ? message.chat : null;
    case "chat": {
      if (!chat) return chat;
      const messages = appendMessage(chat.messages, message.data);
      if (messages === chat.messages) return chat;
      return { ...chat, messages: messages.slice(-MAX_CHAT_MESSAGES) };
    }
    default:
      return chat;
  }
}

/**
 * The chat after the server refused a message: "closed" disables it (the
 * panel then says why), "unavailable" or "disabled" means this member has
 * no chat here.
 * Null for other refusals, which the panel shows as they are.
 */
export function chatAfterRefusal(
  chat: StudyChatState | null,
  code: string | undefined
): { chat: StudyChatState | null } | null {
  if (code === "CHAT_CLOSED") return { chat: chat && (chat.enabled ? { ...chat, enabled: false } : chat) };
  // No chat here, or this member has chat turned off in their settings
  if (code === "CHAT_UNAVAILABLE" || code === "CHAT_DISABLED") return { chat: null };
  return null;
}

/**
 * Whether to ask the server to bring the room's line up to the game
 * (sync_game): only in a room watching a game that isn't over in the room
 * yet. Once it is, the server leaves the room alone (its game moves may
 * even have been deleted), so asking would do nothing.
 */
export function wantsGameSync(snapshot: Pick<StudyRoomSnapshot, "room" | "state"> | null): boolean {
  return snapshot?.room.gameId != null && snapshot.state.game?.over !== true;
}

/**
 * Whether the room's state, just received, should be followed by a
 * sync_game: once per connection (the game socket asks again on every
 * move), and only while wantsGameSync.
 */
export const gameSyncOnConnect = (
  snapshot: Pick<StudyRoomSnapshot, "room" | "state"> | null,
  alreadySynced: boolean
): boolean => !alreadySynced && wantsGameSync(snapshot);

/**
 * The node of the watched game's latest move ("Live"); null in an ordinary
 * room, and in one whose game is over and whose game moves were all deleted
 * since. Before the game's first move it is the starting position.
 */
export function liveNodeOf(state: StudyState): string | null {
  if (!state.game) return null;
  return state.game.line.at(-1) ?? (state.game.over ? null : STUDY_ROOT_ID);
}

/**
 * Nodes that can't be deleted or pushed out of the main line: the watched
 * game's moves while it is being played (the server refuses it too).
 */
export function protectedNodes(state: StudyState): ReadonlySet<string> {
  return new Set(state.game && !state.game.over ? state.game.line : []);
}

/** The main-line node that promoting `id`'s variation would push aside, if any. */
export function demotedBy(state: StudyState, id: string): string | null {
  let child = nodeOf(state, id);
  while (child && child.parentId !== null) {
    const parent = nodeOf(state, child.parentId);
    if (!parent) return null;
    if (parent.children[0] !== child.id) return parent.children[0] ?? null;
    child = parent;
  }
  return null;
}

export function nodeOf(state: Pick<StudyState, "nodes">, id: string): StudyNode | undefined {
  return Object.hasOwn(state.nodes, id) ? state.nodes[id] : undefined;
}

export function rootOf(state: Pick<StudyState, "nodes">): StudyNode {
  return state.nodes[STUDY_ROOT_ID]!;
}

/** Node ids from the root (exclusive) to the node. */
export function pathTo(state: StudyState, id: string): string[] {
  const path: string[] = [];
  let node = nodeOf(state, id);
  while (node && node.parentId !== null) {
    path.unshift(node.id);
    node = nodeOf(state, node.parentId);
  }
  return path;
}

/** The last node reached by following main continuations from `id`. */
export function endOfLine(state: StudyState, id: string): string {
  let node = nodeOf(state, id);
  while (node?.children[0]) node = nodeOf(state, node.children[0]);
  return node?.id ?? id;
}

/** True when the node is off the main line somewhere along its path. */
export function isInVariation(state: StudyState, id: string): boolean {
  let node = nodeOf(state, id);
  while (node && node.parentId !== null) {
    const parent = nodeOf(state, node.parentId);
    if (parent && parent.children[0] !== node.id) return true;
    node = parent;
  }
  return false;
}

/**
 * The main-line node at the same move number as `id` (or the deepest one
 * before it, if the main line is shorter): "back to the main line".
 */
export function mainLineAt(state: StudyState, id: string): string {
  const target = nodeOf(state, id);
  let node = rootOf(state);
  while (target && node.ply < target.ply && node.children[0]) node = nodeOf(state, node.children[0])!;
  return node.id;
}

/** Number of moves in the study (the root isn't one). */
export function studyMoveCount(state: StudyState): number {
  return Object.keys(state.nodes).length - 1;
}

/**
 * The tree in the shape the analysis board's move list uses, so the same
 * components (move rows, variation lines) can render it. Node ids are kept.
 * From the nodes alone: where the room is looking doesn't change the tree.
 */
export function toAnalysisTree(state: Pick<StudyState, "nodes">): AnalysisNode {
  const convert = (node: StudyNode): AnalysisNode => ({
    id: node.id,
    fen: node.fen,
    ply: node.ply,
    move:
      node.san && node.uci
        ? {
            san: node.san,
            uci: node.uci,
            from: node.uci.slice(0, 2) as Square,
            to: node.uci.slice(2, 4) as Square,
          }
        : null,
    children: node.children.flatMap((id) => {
      const child = nodeOf(state, id);
      return child ? [convert(child)] : [];
    }),
    isGameMove: true,
  });
  return convert(rootOf(state));
}

const isWhiteMove = (node: StudyNode) => (node.ply - 1) % 2 === 0;
const moveNumber = (node: StudyNode) => Math.floor((node.ply - 1) / 2) + 1;

/** A comment as PGN: braces can't be nested, so they're dropped. */
const pgnComment = (text: string) => (text ? `{${text.replace(/[{}]/g, "")}}` : "");

/**
 * The study as PGN, with variations in parentheses and comments in braces
 * (a comment on the starting position goes before the first move).
 */
export function toStudyPgn(state: StudyState, headers: Record<string, string> = {}): string {
  const root = rootOf(state);
  const allHeaders = { ...headers };
  if (root.fen !== DEFAULT_POSITION) {
    allHeaders.SetUp = "1";
    allHeaders.FEN = root.fen;
  }
  const result = allHeaders.Result ?? "*";

  const moveText = (node: StudyNode, forceNumber: boolean) => {
    const san = node.san!;
    const text = isWhiteMove(node)
      ? `${moveNumber(node)}. ${san}`
      : forceNumber
        ? `${moveNumber(node)}... ${san}`
        : san;
    return node.comment ? `${text} ${pgnComment(node.comment)}` : text;
  };

  const writeLine = (parent: StudyNode, forceNumber: boolean, out: string[]) => {
    const [mainId, ...variationIds] = parent.children;
    const main = mainId ? nodeOf(state, mainId) : undefined;
    if (!main) return;
    out.push(moveText(main, forceNumber));
    for (const id of variationIds) {
      const variation = nodeOf(state, id);
      if (!variation) continue;
      const inner = [moveText(variation, true)];
      writeLine(variation, variation.comment !== "", inner);
      out.push(`(${inner.join(" ")})`);
    }
    // After a comment or a variation, black's reply needs its number again
    writeLine(main, variationIds.length > 0 || main.comment !== "", out);
  };

  const moves: string[] = [];
  if (root.comment) moves.push(pgnComment(root.comment));
  writeLine(root, true, moves);
  const headerText = Object.entries(allHeaders)
    .map(([key, value]) => `[${key} "${value.replace(/["\\]/g, "\\$&")}"]`)
    .join("\n");
  const movetext = [...moves, result].join(" ");
  return headerText ? `${headerText}\n\n${movetext}` : movetext;
}

/** A shape drawn on the board (chessground's DrawShape, as far as we use it). */
export interface BoardShape {
  orig: string;
  dest?: string | undefined;
  brush?: string | undefined;
}

const isStudyBrush = (brush: string | undefined): brush is StudyBrush =>
  STUDY_BRUSHES.includes(brush as StudyBrush);

/** Shapes the user drew, as the room stores them (other brushes are dropped). */
export function toStudyShapes(shapes: BoardShape[]): StudyShape[] {
  return shapes.flatMap((shape) =>
    isStudyBrush(shape.brush)
      ? [{ orig: shape.orig, brush: shape.brush, ...(shape.dest && shape.dest !== shape.orig ? { dest: shape.dest } : {}) }]
      : []
  );
}

const SQUARE = /^[a-h][1-8]$/;

/**
 * The room's shapes as chessground draws them: only an origin, an optional
 * destination and one of the room's brushes, each checked, so nothing else
 * the server sent (e.g. customSvg or label, which chessground renders as
 * HTML) ever reaches the board.
 */
export function toBoardShapes(shapes: unknown): { orig: Square; dest?: Square; brush: StudyBrush }[] {
  if (!Array.isArray(shapes)) return [];
  return shapes.flatMap((shape: unknown) => {
    if (typeof shape !== "object" || shape === null) return [];
    const { orig, dest, brush } = shape as Record<string, unknown>;
    if (typeof orig !== "string" || !SQUARE.test(orig)) return [];
    if (typeof brush !== "string" || !isStudyBrush(brush)) return [];
    // No dest, or dest on orig, is a circle; a dest that isn't a square drops the shape
    const circle = dest === undefined || dest === null || dest === orig;
    const arrow = !circle && typeof dest === "string" && SQUARE.test(dest);
    if (!circle && !arrow) return [];
    return [{ orig: orig as Square, ...(arrow ? { dest: dest as Square } : {}), brush }];
  });
}

/** Same shapes, compared by squares and colour, in any order. */
export function sameShapes(a: StudyShape[], b: StudyShape[]): boolean {
  if (a.length !== b.length) return false;
  const key = (s: StudyShape) => `${s.orig}${s.dest ?? ""}${s.brush}`;
  const keys = new Set(a.map(key));
  return b.every((s) => keys.has(key(s)));
}

/** The server's message for a failed request, or `fallback`. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { error?: unknown } | undefined)?.error;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

/** The server's error code for a failed request, if any. */
export function apiErrorCode(error: unknown): string | undefined {
  if (!isAxiosError(error)) return undefined;
  const code = (error.response?.data as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : undefined;
}
