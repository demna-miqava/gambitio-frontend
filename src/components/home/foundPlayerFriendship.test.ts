import { describe, expect, it } from "vitest";
import type { FriendRequest } from "@/features/friends/types/requests.types";
import { foundPlayerFriendship } from "./foundPlayerFriendship";

const request = (senderId: number, receiverId: number): FriendRequest => ({
  id: senderId * 100 + receiverId,
  senderId: String(senderId),
  receiverId: String(receiverId),
  senderUsername: "",
  receiverUsername: "",
  senderAvatarUrl: "",
  receiverAvatarUrl: "",
  createdAt: "2026-12-01T00:00:00.000Z",
});

const none = { sent: [], received: [] };

describe("foundPlayerFriendship", () => {
  it("offers Add for a stranger", () => {
    expect(foundPlayerFriendship({ id: 2, isFriend: false }, none)).toEqual({ kind: "none" });
  });

  it("knows a friend from the search itself", () => {
    expect(foundPlayerFriendship({ id: 2, isFriend: true }, none)).toEqual({ kind: "friends" });
  });

  it("finds the request you sent them", () => {
    const pending = { sent: [request(1, 2)], received: [] };
    expect(foundPlayerFriendship({ id: 2, isFriend: false }, pending)).toEqual({ kind: "request-sent" });
  });

  it("finds the request they sent you, to accept", () => {
    const theirs = request(2, 1);
    const pending = { sent: [request(1, 3)], received: [theirs] };
    expect(foundPlayerFriendship({ id: 2, isFriend: false }, pending)).toEqual({
      kind: "request-received",
      request: theirs,
    });
  });

  it("doesn't take someone else's request for theirs", () => {
    const pending = { sent: [request(1, 3)], received: [request(4, 1)] };
    expect(foundPlayerFriendship({ id: 2, isFriend: false }, pending)).toEqual({ kind: "none" });
  });
});
