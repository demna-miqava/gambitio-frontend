import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { BrandLogo } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { withRedirect } from "@/routes/redirect";
import { PUBLIC_TOOL_PAGES, type PublicPage } from "@/seo/publicPages";
import { cn } from "@/lib/utils";

const TEXT_LINK =
  "rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The page around a tool that is open to visitors: the brand and the way in
 * along the top, the tool, then what the tool is in words (a search engine
 * can't read a chessboard) and links to the other open pages.
 *
 * Presentation only, and in a file that imports nothing of the app's data
 * layer: the build also renders it to the page's HTML file, with a
 * placeholder where the tool goes (src/prerender.tsx), and the landing page
 * uses its footer.
 */
export const PublicShell = ({ page, children }: { page: PublicPage | undefined; children: ReactNode }) => {
  const { pathname, search } = useLocation();
  // Signing in or up from a tool comes back to it, position and all
  const here = `${pathname}${search}`;
  const signInHref = withRedirect(ROUTES.AUTH.SIGN_IN, here);
  const signUpHref = withRedirect(ROUTES.AUTH.SIGN_UP, here);

  return (
    // The header's height, for the board's size (see .game-layout in index.css)
    <div className="flex min-h-svh flex-col [--app-top-bar-height:3.5rem]">
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-8">
          <Link
            to={ROUTES.LANDING}
            aria-label="Gambitio home"
            className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
          >
            <BrandLogo markClassName="size-7" textClassName="text-xl" />
          </Link>
          {/* Phones have these links at the foot of the page */}
          <nav aria-label="Free tools" className="hidden items-center gap-6 text-sm lg:flex">
            {PUBLIC_TOOL_PAGES.map((tool) => (
              <Link
                key={tool.path}
                to={tool.path}
                aria-current={tool.path === page?.path ? "page" : undefined}
                className={cn(TEXT_LINK, tool.path === page?.path && "font-medium text-foreground")}
              >
                {tool.navLabel}
              </Link>
            ))}
          </nav>
        </div>
        <nav aria-label="Account" className="flex shrink-0 items-center gap-1.5">
          <Button asChild size="sm" variant="ghost">
            <Link to={signInHref}>Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link to={signUpHref}>Play free</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        {children}
      </main>

      {page && page.about.paragraphs.length > 0 && (
        <section aria-labelledby="about-this-page" className="border-t border-border bg-card">
          <div className="mx-auto grid w-full max-w-[1440px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-16 lg:px-8 lg:py-14">
            <div className="max-w-2xl space-y-4">
              <h2 id="about-this-page" className="font-display text-2xl text-foreground sm:text-3xl">
                {page.about.heading}
              </h2>
              {page.about.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-base leading-relaxed text-muted-foreground">
                  {paragraph}
                </p>
              ))}
            </div>
            <div className="space-y-4 lg:pt-1">
              <h2 className="font-display text-xl text-foreground">Play chess on Gambitio</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Live games with friends or a quick pairing, puzzles, bots and Stockfish analysis of
                every game. Free, with no ads.
              </p>
              <Button asChild size="lg">
                <Link to={signUpHref}>
                  Create a free account <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      <PublicFooter currentPath={page?.path} />
    </div>
  );
};

/** The open pages, as plain links: the way around for visitors and search engines alike. */
export const PublicFooter = ({ currentPath, className }: { currentPath?: string; className?: string }) => (
  <footer
    className={cn(
      "mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-4 py-6 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8",
      className
    )}
  >
    <nav aria-label="Gambitio" className="flex flex-wrap gap-x-6 gap-y-2">
      {currentPath !== ROUTES.LANDING && (
        <Link to={ROUTES.LANDING} className={TEXT_LINK}>
          Play chess online
        </Link>
      )}
      {PUBLIC_TOOL_PAGES.filter((tool) => tool.path !== currentPath).map((tool) => (
        <Link key={tool.path} to={tool.path} className={TEXT_LINK}>
          {tool.navLabel}
        </Link>
      ))}
    </nav>
    <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} Gambitio</p>
  </footer>
);
