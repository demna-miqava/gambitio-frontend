import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/Brand";
import { DecorativeBoard } from "@/components/DecorativeBoard";
import { PublicFooter } from "@/components/PublicShell";
import { ROUTES } from "@/constants/routes";
import { usePageMeta } from "@/hooks/usePageMeta";
import {
  BOARD_EDITOR_PAGE,
  COORDINATES_PAGE,
  ENDGAMES_PAGE,
  LANDING_PAGE,
} from "@/seo/publicPages";

const FEATURES = [
  {
    title: "Play online",
    text: "Get paired in seconds at bullet, blitz or rapid, or challenge a friend.",
  },
  {
    title: "Solve puzzles",
    text: "Train tactics at your own pace, race the clock, or survive on three lives.",
  },
  {
    title: "Analyze games",
    text: "Review every game with Stockfish, right in your browser.",
  },
  {
    title: "Track progress",
    text: "Ratings, results and trends for every time control.",
  },
];

/** Open to everyone, no account: each is a page of its own (see PUBLIC_TOOL_PAGES) */
const FREE_TOOLS = [
  {
    page: BOARD_EDITOR_PAGE,
    title: "Board editor",
    text: "Set up any position by dragging pieces or pasting a FEN, and share it with a link.",
  },
  {
    page: COORDINATES_PAGE,
    title: "Coordinates trainer",
    text: "A square's name appears and you click it. How many can you find before the clock runs out?",
  },
  {
    page: ENDGAMES_PAGE,
    title: "Endgame lab",
    text: "45 guided positions against Stockfish, from the basic mates to Lucena and Philidor.",
  },
];

const QUESTIONS = [
  {
    question: "What is Gambitio?",
    answer:
      "Gambitio is a chess website. You play live games against friends and other players, solve puzzles, practice against bots, and review your games with the Stockfish engine, all in the same place.",
  },
  {
    question: "Is Gambitio free?",
    answer:
      "Yes. Playing, puzzles, bots, training and engine analysis are free, and Gambitio shows no ads.",
  },
  {
    question: "Can I play chess with a friend?",
    answer:
      "Yes. Add your friend on Gambitio and challenge them at any time control, rated or just for fun. If nobody is around, Gambitio pairs you with another player in seconds.",
  },
  {
    question: "Do I need an account?",
    answer:
      "Not for the board editor or the coordinates trainer. Playing games, solving puzzles and keeping your ratings and history need an account, which takes a minute to create.",
  },
];

const IntroPage = () => {
  usePageMeta(LANDING_PAGE);

  return (
    <div className="relative min-h-svh overflow-hidden">

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandLogo />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Button variant="ghost" asChild>
            <Link to={ROUTES.AUTH.SIGN_IN}>Sign in</Link>
          </Button>
          <Button asChild className="hidden sm:inline-flex">
            <Link to={ROUTES.AUTH.SIGN_UP}>Get started</Link>
          </Button>
        </nav>
      </header>

      <main className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <section className="grid items-center gap-12 py-10 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20">
          <div className="space-y-7">
            {/* The name is part of the heading: it is what people search for */}
            <h1 className="font-display text-[2.6rem] leading-[1.05] text-foreground sm:text-6xl">
              <span className="mb-7 block font-sans text-sm leading-normal font-normal tracking-normal text-muted-foreground">
                Gambitio · Free online chess, no ads
              </span>
              Play better chess,
              <br />
              <em className="font-normal text-muted-foreground">one move at a time.</em>
            </h1>
            <p className="max-w-lg text-base text-muted-foreground sm:text-lg">
              Gambitio brings live games, puzzles and engine analysis together
              in one calm, focused place.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="xl">
                <Link to={ROUTES.AUTH.SIGN_UP}>
                  Create a free account <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="xl" variant="outline">
                <Link to={ROUTES.AUTH.SIGN_IN}>I already have an account</Link>
              </Button>
            </div>
          </div>

          <div className="mx-auto w-full max-w-md lg:max-w-none">
            <DecorativeBoard />
          </div>
        </section>

        <section
          aria-label="What you can do"
          className="grid gap-x-8 gap-y-8 rounded-2xl bg-card p-6 sm:grid-cols-2 sm:p-8 lg:grid-cols-4"
        >
          {FEATURES.map(({ title, text }) => (
            <div key={title}>
              <h2 className="font-display text-xl text-foreground">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>

        <section aria-labelledby="free-tools-heading" className="py-14 sm:py-20">
          <div className="max-w-2xl space-y-2">
            <h2 id="free-tools-heading" className="font-display text-3xl text-foreground sm:text-4xl">
              Free chess tools
            </h2>
            <p className="text-base text-muted-foreground">
              Open to everyone, right now. No account needed to look around.
            </p>
          </div>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {FREE_TOOLS.map(({ page, title, text }) => (
              <li key={page.path}>
                <Link
                  to={page.path}
                  className="group flex h-full flex-col gap-2 rounded-2xl bg-card p-6 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <h3 className="flex items-center justify-between gap-3 font-display text-xl text-foreground">
                    {title}
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    />
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="about-heading"
          className="grid gap-x-16 gap-y-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[1fr_1.6fr]"
        >
          <h2 id="about-heading" className="font-display text-3xl text-foreground sm:text-4xl">
            About Gambitio
          </h2>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {QUESTIONS.map(({ question, answer }) => (
              <div key={question}>
                <dt className="font-medium text-foreground">{question}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <PublicFooter currentPath={ROUTES.LANDING} className="max-w-6xl border-t border-border px-5 sm:px-8 lg:px-8" />
    </div>
  );
};

export default IntroPage;
