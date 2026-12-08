import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";
import { ROUTES } from "@/constants/routes";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { loadUnsaved } from "@/features/table-mode/utils/tableStorage";
import { saveUnsavedTableGame } from "@/features/table-mode/utils/tableSave";

interface OfflineBannerProps {
  /** Signed-in users get Table Mode & Bots links plus automatic table-game sync on reconnect */
  signedIn?: boolean;
}

/**
 * Compact status banner shown when the browser loses network connectivity,
 * highlighting solo modes that continue working offline. Also flushes any
 * queued Table Mode games automatically when the connection returns.
 */
export const OfflineBanner = ({ signedIn = false }: OfflineBannerProps) => {
  const online = useOnlineStatus();
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOfflineRef.current = true;
      return;
    }
    if (!signedIn || !wasOfflineRef.current) return;
    wasOfflineRef.current = false;

    const queued = loadUnsaved();
    if (queued.length === 0) return;

    void Promise.allSettled(queued.map((item) => saveUnsavedTableGame(item))).then((results) => {
      const synced = results.filter((r) => r.status === "fulfilled").length;
      if (synced > 0) {
        toast.success(
          synced === 1
            ? "Back online — synced 1 offline table game."
            : `Back online — synced ${synced} offline table games.`
        );
      }
    });
  }, [online, signedIn]);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-foreground"
    >
      <span className="inline-flex items-center gap-1.5 font-medium">
        <WifiOff className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        You're offline. Solo modes still work:
      </span>
      <nav aria-label="Offline modes" className="flex flex-wrap items-center gap-2.5">
        {signedIn && (
          <>
            <Link to={ROUTES.TABLE} className="font-medium text-primary hover:underline">
              Table mode
            </Link>
            <Link to={ROUTES.PLAY_BOTS} className="font-medium text-primary hover:underline">
              Bots
            </Link>
          </>
        )}
        <Link to={ROUTES.ENDGAMES} className="font-medium text-primary hover:underline">
          Endgames
        </Link>
        <Link to={ROUTES.COORDINATES} className="font-medium text-primary hover:underline">
          Coordinates
        </Link>
        <Link to={ROUTES.TOOLS.BOARD_EDITOR} className="font-medium text-primary hover:underline">
          Board editor
        </Link>
      </nav>
    </div>
  );
};
