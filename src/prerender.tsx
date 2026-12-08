import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import IntroPage from "@/pages/IntroPage";
import { PublicShell } from "@/components/PublicShell";
import { LANDING_PAGE, PUBLIC_PAGES, type PublicPage } from "@/seo/publicPages";
import { pageFile, pageHtml, sitemapXml } from "@/seo/pageHtml";

/**
 * Build-time only: scripts/prerender.mjs bundles this file for Node and
 * calls it once per public page, after `vite build`, to write that page's
 * HTML file. Never part of the app the browser loads.
 *
 * The landing page is rendered whole. A tool is rendered as the page around
 * it (PublicShell: header, what the tool is, links) with its name and
 * description where the tool will be; the tool itself needs a browser.
 */

const toolPlaceholder = (page: PublicPage) => (
  <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center gap-4 text-center">
    <h1 className="font-display text-3xl leading-tight text-foreground sm:text-4xl">{page.heading}</h1>
    <p className="text-base text-muted-foreground">{page.description}</p>
  </div>
);

const renderContent = (page: PublicPage) =>
  renderToString(
    <StaticRouter location={page.path}>
      {page === LANDING_PAGE ? (
        <IntroPage />
      ) : (
        <PublicShell page={page}>
          {toolPlaceholder(page)}
        </PublicShell>
      )}
    </StaticRouter>
  );

/** Every file to write into dist/, from the built index.html */
export const prerender = (template: string): { file: string; contents: string }[] => [
  ...PUBLIC_PAGES.map((page) => ({
    file: pageFile(page),
    contents: pageHtml(template, page, renderContent(page)),
  })),
  { file: "sitemap.xml", contents: sitemapXml() },
];
