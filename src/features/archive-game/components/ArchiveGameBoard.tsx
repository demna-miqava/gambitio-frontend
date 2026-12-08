import { BoardLayout } from "@/features/game/components/BoardLayout";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { PlayerPopover } from "@/features/profile/components/PlayerPopover";
import { useChessBoardContext } from "@/features/game/contexts/ChessBoardContext";
import { AnalysisPromotion } from "./AnalysisPromotion";
import { BotAvatar } from "@/features/play-bots/components/BotAvatar";
import { useArchiveGame } from "../contexts/ArchiveGameContext";
import { useGameReview } from "@/features/game-review/contexts/GameReviewContext";
import { ReviewClock } from "@/features/game-review/components/ReviewClock";
import { useUser } from "@/hooks/useUser";
import { boardLabel } from "../utils/announce";

interface ArchivePlayer {
  /** Missing for the computer and for imported games */
  id?: number | null;
  username: string;
  rating: number;
  provisional?: boolean;
  avatarUrl?: string | null;
}

/**
 * The avatar, opening the player's card when they have an account.
 * `gameId`: this game, when the viewer played in it (sent with a report).
 */
const Avatar = ({ player, gameId }: { player: ArchivePlayer; gameId?: number }) => {
  const avatar = (
    <PlayerAvatar username={player.username} avatarUrl={player.avatarUrl} size="sm" />
  );
  return player.id != null ? (
    <PlayerPopover
      player={{ ...player, id: player.id }}
      {...(gameId !== undefined && { gameId })}
    >
      {avatar}
    </PlayerPopover>
  ) : (
    avatar
  );
};

interface ArchiveGameBoardProps {
  whitePlayer: ArchivePlayer;
  blackPlayer: ArchivePlayer;
  /** Kept for callers; finished games don't show clocks */
  timeControl?: number;
  /** The computer's side in a bot game (gets a bot avatar) */
  botSide?: "white" | "black";
  /** The stored game's id (not for imported games) */
  gameId?: number;
  /** Played at a real board (table mode): no ratings, and nothing to report */
  tableGame?: boolean;
}

const ArchiveGameBoard = ({
  whitePlayer,
  blackPlayer,
  botSide,
  gameId,
  tableGame = false,
}: ArchiveGameBoardProps) => {
  // A report can carry the game only when the viewer played in it
  const { id: viewerId } = useUser();
  const ownGameId =
    !tableGame && viewerId != null && (whitePlayer.id === viewerId || blackPlayer.id === viewerId)
      ? gameId
      : undefined;
  // Rows follow the board when it's flipped
  const { boardRef, orientation } = useChessBoardContext();
  const { currentNode } = useArchiveGame();
  const review = useGameReview();

  const topSide = orientation === "white" ? "black" : "white";
  const topPlayer = topSide === "white" ? whitePlayer : blackPlayer;
  const bottomPlayer = topSide === "white" ? blackPlayer : whitePlayer;

  const clockFor = (side: "white" | "black") => {
    const snap = review?.currentClock;
    const timeline = review?.clockTimeline;
    if (!snap || !timeline) return undefined;
    const ms = side === "white" ? snap.whiteMs : snap.blackMs;
    return (
      <ReviewClock
        side={side}
        ms={ms}
        active={snap.mover === side}
        lowTimeMs={timeline.lowTimeMs}
      />
    );
  };

  return (
    <BoardLayout
      boardRef={boardRef}
      boardLabel={boardLabel(currentNode)}
      material={{ fen: currentNode.fen, bottom: orientation }}
      topPlayerClock={clockFor(topSide)}
      bottomPlayerClock={clockFor(orientation)}
      topPlayer={{
        name: topPlayer.username,
        startingRating: tableGame ? undefined : topPlayer.rating,
        provisional: !tableGame && topPlayer.provisional,
        avatar: botSide === topSide ? (
          <BotAvatar rating={topPlayer.rating} className="size-8 rounded-lg" />
        ) : (
          <Avatar player={topPlayer} gameId={ownGameId} />
        ),
      }}
      bottomPlayer={{
        name: bottomPlayer.username,
        startingRating: tableGame ? undefined : bottomPlayer.rating,
        provisional: !tableGame && bottomPlayer.provisional,
        avatar: botSide === orientation ? (
          <BotAvatar rating={bottomPlayer.rating} className="size-8 rounded-lg" />
        ) : (
          <Avatar player={bottomPlayer} gameId={ownGameId} />
        ),
      }}
    >
      <AnalysisPromotion />
    </BoardLayout>
  );
};

export default ArchiveGameBoard;
