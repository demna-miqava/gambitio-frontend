import type { FoundPlayer } from "@/services/user";
import type { FriendRequest } from "@/features/friends/types/requests.types";

export type FoundPlayerFriendship =
  | { kind: "friends" }
  | { kind: "request-sent" }
  | { kind: "request-received"; request: FriendRequest }
  | { kind: "none" };

/**
 * How you stand with a player the search found: the search says whether
 * they're a friend, your pending requests say whether one is out either
 * way. No lookup per player (useFriendship's), since a search lists several.
 */
export const foundPlayerFriendship = (
  player: Pick<FoundPlayer, "id" | "isFriend">,
  pending: { sent: readonly FriendRequest[]; received: readonly FriendRequest[] }
): FoundPlayerFriendship => {
  if (player.isFriend) return { kind: "friends" };
  // The request ids come back as strings
  const id = String(player.id);
  if (pending.sent.some((request) => String(request.receiverId) === id)) return { kind: "request-sent" };
  const received = pending.received.find((request) => String(request.senderId) === id);
  return received ? { kind: "request-received", request: received } : { kind: "none" };
};
