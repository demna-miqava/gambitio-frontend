import { Link, Navigate, matchPath, useLocation } from "react-router-dom";
import { useUser } from "@/hooks/useUser";
import { FullScreenLoader } from "./FullScreenLoader";
import { ROUTES } from "@/constants/routes";
import { Button } from "./ui/button";
import { REDIRECT_PARAM, getSafeRedirect, withRedirect } from "@/routes/redirect";
import { mayBeSignedIn } from "@/utils/sessionHint";
import { PUBLIC_PAGES, PUBLIC_TOOL_PAGES } from "@/seo/publicPages";

const publicRoutes: string[] = [
  ROUTES.LANDING,
  ROUTES.AUTH.SIGN_IN,
  ROUTES.AUTH.SIGN_UP,
];

/**
 * Pages for everyone: shown to signed-out visitors like the public routes,
 * but a signed-in user stays on them too instead of being sent home. The
 * tools among them have a visitor's version and one inside the app
 * (AppRoutes picks).
 */
const openRoutes: string[] = [ROUTES.SHARED_GAME, ROUTES.CHALLENGE, ...PUBLIC_TOOL_PAGES.map((page) => page.path)];

/**
 * The pages a search engine may list (src/seo/publicPages.ts): the landing
 * page and the open tools. None of them needs to know who is asking before
 * it can show something.
 */
const pagesThatDontWait: string[] = PUBLIC_PAGES.map((page) => page.path);

/** Matched as the router does: any case, with or without a trailing slash */
const isOneOf = (patterns: string[], pathname: string) =>
  patterns.some((pattern) => matchPath(pattern, pathname) !== null);

const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const isPublicRoute = isOneOf(publicRoutes, location.pathname);
  const isOpenRoute = isOneOf(openRoutes, location.pathname);
  const isProfileSetupRoute = isOneOf([ROUTES.AUTH.PROFILE_SETUP], location.pathname);
  const { isPending, isAuthenticated, hasProfile, isError, refetch } = useUser();

  if (isPending) {
    // The landing page and the open tools need nothing from Clerk, so a
    // first-time visitor (or a search engine reading the site) gets them
    // straight away instead of a spinner until Clerk's script and its calls
    // come back. A browser that looks signed in keeps the loader: it is
    // about to be sent home, or shown the tool inside the app
    if (isOneOf(pagesThatDontWait, location.pathname) && !mayBeSignedIn()) {
      return <>{children}</>;
    }
    // Waiting on Clerk and the profile status call; with the API down this
    // turns into the error below after ~1-2s (useUser retries once)
    return <FullScreenLoader slowMessage="Connecting to Gambitio…" />;
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="flex min-h-svh w-full flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <h1 className="font-display text-2xl text-foreground">
          Can't reach Gambitio
        </h1>
        <p className="text-sm text-muted-foreground">
          Check your connection and try again.
        </p>
        <Button onClick={() => refetch()}>Retry</Button>
        <div className="pt-2 text-xs text-muted-foreground">
          Offline? Practice solo:{" "}
          <Link to={ROUTES.TOOLS.BOARD_EDITOR} className="font-medium text-primary hover:underline">
            Board editor
          </Link>
          {" · "}
          <Link to={ROUTES.COORDINATES} className="font-medium text-primary hover:underline">
            Coordinates
          </Link>
          {" · "}
          <Link to={ROUTES.ENDGAMES} className="font-medium text-primary hover:underline">
            Endgames
          </Link>
        </div>
      </div>
    );
  }

  // User is authenticated via Clerk
  if (isAuthenticated) {
    // User doesn't have a chess profile yet
    if (!hasProfile) {
      // Already on profile setup page, allow
      if (isProfileSetupRoute) {
        return <>{children}</>;
      }
      // Redirect to profile setup
      // (keeping where they were headed, e.g. a game link)
      const destination =
        new URLSearchParams(location.search).get(REDIRECT_PARAM) ??
        `${location.pathname}${location.search}${location.hash}`;
      return <Navigate to={withRedirect(ROUTES.AUTH.PROFILE_SETUP, destination)} replace />;
    }

    // User has profile - redirect away from public routes and profile setup,
    // to the page they were sent to sign in from (if it's one of ours)
    if (isPublicRoute || isProfileSetupRoute) {
      const destination = new URLSearchParams(location.search).get(REDIRECT_PARAM);
      return <Navigate to={getSafeRedirect(destination)} replace />;
    }
  } else {
    // User is not authenticated
    // Allow public routes
    if (isPublicRoute || isOpenRoute) {
      return <>{children}</>;
    }
    // Redirect unauthenticated users to sign in, then back to this page
    const here = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={withRedirect(ROUTES.AUTH.SIGN_IN, here)} replace />;
  }

  return <>{children}</>;
};

export default AuthGuard;
