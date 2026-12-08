import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { FullScreenLoader } from "@/components/FullScreenLoader";
import { PublicShell } from "@/components/PublicShell";
import { GuestSettingsProvider } from "@/features/settings/SettingsContext";
import { ChessSoundProvider } from "@/features/game/contexts/ChessSoundContext";
import { publicPageForPath } from "@/seo/publicPages";
import { KeyboardShortcutsDialog } from "./KeyboardShortcutsDialog";
import { OfflineBanner } from "./OfflineBanner";

/**
 * Layout route for the tools a visitor can use without an account (signed-in
 * users get the same pages inside AppLayout). The tools read the settings
 * and the sound player from context, as they do in the app: here both come
 * without an account behind them.
 */
export const PublicLayout = () => {
  const { pathname } = useLocation();
  return (
    <GuestSettingsProvider>
      <ChessSoundProvider>
        <KeyboardShortcutsDialog />
        <OfflineBanner />
        <PublicShell page={publicPageForPath(pathname)}>
          <ErrorBoundary scope="page" resetKey={pathname}>
            <Suspense fallback={<FullScreenLoader height="h-[60vh] w-full" />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </PublicShell>
      </ChessSoundProvider>
    </GuestSettingsProvider>
  );
};
