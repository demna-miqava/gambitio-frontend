import { ROUTES } from "@/constants/routes";

/**
 * The pages a visitor can open without signing in, which are the pages a
 * search engine can list. One place for what each of them says about itself:
 * the tab title and <head> tags (usePageMeta), the page file the build writes
 * for it (scripts/prerender.mjs, so the tags and the text are in the HTML the
 * server sends, not only there once the scripts have run) and the sitemap.
 *
 * Adding a page here is not enough to open it: AuthGuard decides who gets in
 * (see `isPublicPagePath` there) and AppRoutes what it renders.
 */

export const SITE_NAME = "Gambitio";
export const SITE_URL = "https://gambitio.demnamikava.dev";

export interface PublicPage {
  /** The page's address, as in ROUTES: no trailing slash (but for "/") */
  path: string;
  /** The whole <title>, with the site's name in it */
  title: string;
  /** For search results and link previews: a sentence or two */
  description: string;
  /** The visitor's page only: its <h1> until the page's own code has loaded */
  heading: string;
  /** The link to this page in the visitor's header and footer */
  navLabel: string;
  /**
   * What the page is, in words, below the tool: a search engine can't read
   * a chessboard, and a visitor from a search result has never seen the site
   */
  about: { heading: string; paragraphs: string[] };
}

export const LANDING_PAGE: PublicPage = {
  path: ROUTES.LANDING,
  title: `${SITE_NAME} · Play chess online with friends`,
  description:
    "Gambitio is a free place to play chess online: live games with friends or a quick pairing, puzzles, bots, endgame training and Stockfish analysis of every game. No ads.",
  heading: "Play better chess, one move at a time.",
  navLabel: "Home",
  about: { heading: "", paragraphs: [] },
};

export const BOARD_EDITOR_PAGE: PublicPage = {
  path: ROUTES.TOOLS.BOARD_EDITOR,
  title: `Chess board editor: set up any position · ${SITE_NAME}`,
  description:
    "A free chess board editor. Drag pieces to set up any position, or paste a FEN, then copy the FEN or a link to the position. No account needed.",
  heading: "Chess board editor",
  navLabel: "Board editor",
  about: {
    heading: "Set up any chess position",
    paragraphs: [
      "Gambitio's board editor is a free way to put any chess position on a board. Drag pieces around, take spare ones from the trays, or paste a FEN and the board follows. Choose the side to move, the castling rights and the en passant square, and the editor tells you if the position can't be played.",
      "The position is always in the page's address, so copying the link shares exactly what you see. With a free Gambitio account you can go on from here: analyze the position with Stockfish, or play it out against a bot.",
    ],
  },
};

export const COORDINATES_PAGE: PublicPage = {
  path: ROUTES.COORDINATES,
  title: `Chess coordinates trainer: learn the squares · ${SITE_NAME}`,
  description:
    "A free chess coordinates trainer. A square's name appears and you click it: find as many as you can in 30 seconds, 1 minute or 2, as White or as Black.",
  heading: "Chess coordinates trainer",
  navLabel: "Coordinates trainer",
  about: {
    heading: "Learn the names of the squares",
    paragraphs: [
      "Knowing at once where e4, f6 or c3 is makes it easier to read chess books, follow commentary and write down your own games. In Gambitio's coordinates trainer a square's name appears and you click that square, as many as you can before the clock runs out.",
      "Train for 30 seconds, a minute or two, from White's side or Black's, with the pieces on the board or without them. Your scores are kept in this browser; with a free Gambitio account they are saved with your profile and follow you to every device.",
    ],
  },
};

export const ENDGAMES_PAGE: PublicPage = {
  path: ROUTES.ENDGAMES,
  title: `Chess endgame practice: 45 positions against Stockfish · ${SITE_NAME}`,
  description:
    "Practice the chess endgames that decide games: basic checkmates, king and pawn, the opposition, Lucena and Philidor. 45 guided positions, played against Stockfish.",
  heading: "Chess endgame practice",
  navLabel: "Endgame lab",
  about: {
    heading: "Endgames you can practice, not only read about",
    paragraphs: [
      "Gambitio's endgame lab is a set of guided positions, from mating with king and queen to the Lucena and Philidor positions in rook endgames. Each one has a clear goal (checkmate, promote the pawn, or hold the draw), a short lesson on the idea behind it and hints when you are stuck.",
      "You play every position against Stockfish at full strength, as often as you like, and the lab keeps track of the ones you have solved. Playing the positions is free and needs a Gambitio account, which is free too.",
    ],
  },
};

/** The tools open to visitors, in the order the visitor's header lists them */
export const PUBLIC_TOOL_PAGES: PublicPage[] = [BOARD_EDITOR_PAGE, COORDINATES_PAGE, ENDGAMES_PAGE];

/** Every page a search engine may list, the home page first */
export const PUBLIC_PAGES: PublicPage[] = [LANDING_PAGE, ...PUBLIC_TOOL_PAGES];

/** "/Editor/" and "/editor" are one page, as the router sees them */
export const normalizePath = (pathname: string) => pathname.replace(/\/+$/, "").toLowerCase() || "/";

export const publicPageForPath = (pathname: string): PublicPage | undefined => {
  const path = normalizePath(pathname);
  return PUBLIC_PAGES.find((page) => page.path === path);
};

export const pageUrl = (page: Pick<PublicPage, "path">) => `${SITE_URL}${page.path}`;
