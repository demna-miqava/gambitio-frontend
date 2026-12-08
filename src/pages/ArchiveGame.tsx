import { ChessBoardProvider } from "@/features/game/contexts/ChessBoardContext";
import { ArchiveGameProvider } from "@/features/archive-game/contexts/ArchiveGameContext";
import { GameLoadError } from "@/features/archive-game/components/GameLoadError";
import { EngineAnalysisProvider } from "@/features/engine-analysis";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { REVIEW_PARAM, getGameRoute } from "@/constants/routes";
import { useGameData } from "@/features/archive-game/hooks/useGameData";
import { useUser } from "@/hooks/useUser";
import type { PlayerColor } from "@/features/game/types/game.types";
import { FullScreenLoader } from "@/components/FullScreenLoader";
import { GameLayout } from "@/features/game/components/GameLayout";
import BoardSection from "@/features/archive-game/components/BoardSection";
import ArchiveGameSidebar from "@/features/archive-game/components/ArchiveGameSidebar";
import { GameModeProvider } from "@/features/game/modes/GameModeProvider";
import { GAME_MODES } from "@/features/game/modes/types";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { GameReviewProvider, SaveReviewAccuracy } from "@/features/game-review";
import { buildGameClockTimeline } from "@/features/game-review/utils/clockTimeline";
import { ShareGifProvider } from "@/features/share-gif";
import { ShareLinkProvider } from "@/features/shared-game";
import { parsePositiveId } from "@/utils/ids";

const ArchiveGame = () => {
  const { gameId } = useParams();
  // Only a plain numeric id reaches the API (React Router decodes "%2F")
  const validId = parsePositiveId(gameId);
  const { data: gameData, isPending, isFetching, error, refetch } = useGameData(validId, {
    requireFinished: true,
  });
  const [searchParams] = useSearchParams();
  // Links from the end of a game ask for the review to start right away
  const autoStartReview = searchParams.get(REVIEW_PARAM) === "1";
  const { id: currentUserId } = useUser();
  useDocumentTitle(
    gameData
      ? `${gameData.whitePlayer.username} vs ${gameData.blackPlayer.username}`
      : undefined
  );

  if (validId === null) return <GameLoadError error={null} onRetry={() => refetch()} />;

  // A copy cached while the game was on is being replaced: don't show it
  const refreshingUnfinished = gameData?.status !== "finished" && isFetching;
  if (isPending || refreshingUnfinished) {
    return <FullScreenLoader height="h-[60vh] w-full" />;
  }

  if (error || !gameData) {
    return <GameLoadError error={error} onRetry={() => refetch()} />;
  }

  // A game still being played has no analysis view, for anyone: it would put
  // the engine on a live position. It's shown on the live page instead.
  if (gameData.status === "in_progress") {
    return <Navigate to={getGameRoute(gameData.id)} replace />;
  }

  // Players see the board from their side; everyone else from white's
  const playerColor: PlayerColor =
    gameData.blackPlayer.id === currentUserId ? "black" : "white";

  const result =
    gameData.result === "white_win"
      ? "1-0"
      : gameData.result === "black_win"
        ? "0-1"
        : gameData.result === "draw"
          ? "1/2-1/2"
          : "*";
  const headers: Record<string, string> = {
    Event: "Gambitio game",
    Date: new Date(gameData.createdAt).toISOString().slice(0, 10).replace(/-/g, "."),
    White: gameData.whitePlayer.username,
    Black: gameData.blackPlayer.username,
    WhiteElo: String(gameData.whitePlayer.rating),
    BlackElo: String(gameData.blackPlayer.rating),
    Result: result,
    ...(gameData.time !== null && { TimeControl: `${gameData.time}+${gameData.increment}` }),
  };
  const clockTimeline = buildGameClockTimeline(gameData, gameData.numMoves);

  const page = (
    <ShareGifProvider game={gameData} viewerId={currentUserId}>
      <ShareLinkProvider game={gameData} viewerId={currentUserId}>
        <GameModeProvider mode={GAME_MODES.ARCHIVE}>
          <h1 className="sr-only">
            {`Game review: ${gameData.whitePlayer.username} vs ${gameData.blackPlayer.username}`}
          </h1>
          <GameLayout
            board={<BoardSection gameData={gameData} />}
            fitPanel
            sidebar={<ArchiveGameSidebar />}
          />
        </GameModeProvider>
      </ShareLinkProvider>
    </ShareGifProvider>
  );

  return (
    <ChessBoardProvider color={playerColor} isArchiveMode={true} key={gameId}>
      <ArchiveGameProvider
        pgn={gameData.pgn || ""}
        storageKey={`game:${gameData.id}`}
        headers={headers}
      >
        <EngineAnalysisProvider>
          {/* Computer review is offered once the game is over */}
          {gameData.status === "finished" ? (
            <GameReviewProvider
              storageId={`game:${gameData.id}`}
              autoStart={autoStartReview}
              clockTimeline={clockTimeline}
              players={{
                white: gameData.whitePlayer.username,
                black: gameData.blackPlayer.username,
              }}
            >
              {/* The viewer's own game: what their review comes to goes with it in their lists */}
              {currentUserId !== undefined &&
                (gameData.whitePlayer.id === currentUserId || gameData.blackPlayer.id === currentUserId) && (
                  <SaveReviewAccuracy gameId={gameData.id} />
                )}
              {page}
            </GameReviewProvider>
          ) : (
            page
          )}
        </EngineAnalysisProvider>
      </ArchiveGameProvider>
    </ChessBoardProvider>
  );
};

export default ArchiveGame;
