import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, Clock, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/UserAvatar";
import { QKEY_PLAYER_SEARCH } from "@/constants/queryKeys";
import { PlayerPopover } from "@/features/profile/components/PlayerPopover";
import { usePendingFriendRequests } from "@/features/friends/requests/hooks/usePendingFriendRequests";
import { useFriendRequestAction } from "@/features/friends/requests/hooks/useFriendRequestAction";
import { useSendFriendRequest } from "@/features/friends/suggestions/hooks/useSendFriendRequest";
import { stillMatching } from "@/features/search/stillMatching";
import { useDebounce } from "@/hooks/useDebounce";
import { useUser } from "@/hooks/useUser";
import { searchPlayers, type FoundPlayer } from "@/services/user";
import { foundPlayerFriendship } from "./foundPlayerFriendship";
import { HOME_FRIENDS_LIMIT } from "./constants";

/** What a username can be: anything else finds no player, so it isn't asked */
const USERNAME = /^[a-zA-Z0-9_]{1,30}$/;

const buttonClass = "h-8 shrink-0 px-3 text-[13px] font-semibold max-sm:h-11";
const statusClass = "flex h-8 shrink-0 items-center gap-1.5 px-1 text-[13px] text-muted-foreground max-sm:h-11";

/** Add, or where a request between you stands */
const FriendshipAction = ({ player }: { player: FoundPlayer }) => {
  const { sentRequests, receivedRequests } = usePendingFriendRequests();
  const send = useSendFriendRequest();
  const answer = useFriendRequestAction();
  const status = foundPlayerFriendship(player, { sent: sentRequests, received: receivedRequests });

  switch (status.kind) {
    case "friends":
      return (
        <span className={statusClass}>
          <Check className="size-4" aria-hidden="true" /> Friends
        </span>
      );
    case "request-sent":
      return (
        <span className={statusClass}>
          <Clock className="size-4" aria-hidden="true" /> Sent
        </span>
      );
    case "request-received":
      return (
        <Button
          size="sm"
          className={buttonClass}
          disabled={answer.isPending}
          aria-label={`Accept ${player.username}'s friend request`}
          onClick={() => answer.mutate({ requestId: String(status.request.id), action: "accept" })}
        >
          Accept
        </Button>
      );
    case "none":
      return (
        <Button
          variant="outline"
          size="sm"
          className={`${buttonClass} border-border-strong bg-card`}
          disabled={send.isPending}
          aria-label={`Add ${player.username} as a friend`}
          onClick={() => send.mutate(player.id)}
        >
          Add
        </Button>
      );
  }
};

/**
 * No friends yet: what the panel is for, and a field to find someone by
 * their username without leaving Home. The players whose name matches list
 * under it as you type (the same search as the field at the top of the
 * page): a name opens their card (ratings, your record, their profile), and
 * Add sends them a friend request.
 */
export const FindFirstFriend = () => {
  const { id: userId } = useUser();
  const [text, setText] = useState("");
  const query = text.trim();
  const asked = useDebounce(query, 250);
  const canBeName = USERNAME.test(query);

  const players = useQuery({
    // The same key as the search field's: one answer serves both
    queryKey: [QKEY_PLAYER_SEARCH, asked.toLowerCase()],
    queryFn: ({ signal }) => searchPlayers(asked, signal),
    enabled: canBeName && asked === query,
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
  });

  // Until the answer for what is typed now arrives, only the last answer's
  // players that still match (see stillMatching); never yourself
  const found = canBeName
    ? stillMatching(players.data ?? [], query)
        .filter((player) => player.id !== userId)
        .slice(0, HOME_FRIENDS_LIMIT)
    : [];
  const searching = canBeName && (asked !== query || players.isFetching);

  let message = "";
  if (query && found.length === 0) {
    if (!canBeName) message = "Usernames have only letters, numbers and _.";
    else if (searching) message = "Searching…";
    else if (players.isError) message = "Couldn't search players. Check your connection and try again.";
    else message = `No player called “${query}”.`;
  }

  return (
    <div className="grid content-start gap-2 pt-2 pb-4 text-sm text-muted-foreground">
      <p className="text-[15px] font-semibold text-foreground">No friends added yet</p>
      <p>Find someone by their username. Once they accept, you can challenge each other from here.</p>
      <div className="relative mt-2">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Find a player by username"
          placeholder="Username"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="pl-9 max-sm:h-11"
        />
      </div>
      {found.length > 0 ? (
        <ul aria-label="Players found" aria-busy={searching}>
          {found.map((player) => (
            <li
              key={player.id}
              className="flex items-center gap-3 py-2 text-[15px] text-foreground not-first:border-t not-first:border-border"
            >
              <PlayerPopover player={player} canChallenge>
                <UserAvatar src={player.avatarUrl} username={player.username} className="size-8" />
              </PlayerPopover>
              <span className="min-w-0 flex-1 truncate font-semibold">
                <PlayerPopover player={player} trigger="name" canChallenge>
                  {player.username}
                </PlayerPopover>
              </span>
              <FriendshipAction player={player} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="min-h-[1.4em]" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
};
