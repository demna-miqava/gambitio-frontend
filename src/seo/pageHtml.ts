import { PUBLIC_PAGES, pageUrl, type PublicPage } from "./publicPages";
import { PRERENDERED_ATTRIBUTE } from "@/utils/prerender";

/**
 * The HTML file of one public page, made from the built index.html: the
 * page's own <head> tags in place of the home page's, and its content inside
 * #root. Used at build time (scripts/prerender.mjs, through src/prerender.tsx).
 */

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * `html` with the one match of `pattern` replaced. A tag that isn't there
 * (index.html was changed) stops the build: a page that quietly keeps the
 * home page's canonical address would drop out of search results.
 */
const replaceOnce = (html: string, pattern: RegExp, replacement: string, what: string) => {
  const matches = html.match(new RegExp(pattern.source, `${pattern.flags.replace("g", "")}g`));
  if (matches?.length !== 1) {
    throw new Error(`index.html: expected one ${what}, found ${matches?.length ?? 0}`);
  }
  // A function, so "$&" and the like in the text stay text
  return html.replace(pattern, () => replacement);
};

/** <meta name|property="key" content="..."> whatever its line breaks */
const metaTag = (attribute: "name" | "property", key: string) =>
  new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*/?>`, "i");

export const pageHtml = (template: string, page: PublicPage, content: string): string => {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = escapeHtml(pageUrl(page));

  let html = template;
  // Names the page this file holds, for public/theme-init.js
  html = replaceOnce(html, /<html\s+lang="en">/i, `<html lang="en" data-page="${escapeHtml(page.path)}">`, "<html>");
  html = replaceOnce(html, /<title>[^<]*<\/title>/i, `<title>${title}</title>`, "<title>");
  html = replaceOnce(
    html,
    metaTag("name", "description"),
    `<meta name="description" content="${description}" />`,
    "description"
  );
  html = replaceOnce(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${url}" />`,
    "canonical link"
  );
  html = replaceOnce(
    html,
    metaTag("property", "og:title"),
    `<meta property="og:title" content="${title}" />`,
    "og:title"
  );
  html = replaceOnce(
    html,
    metaTag("property", "og:description"),
    `<meta property="og:description" content="${description}" />`,
    "og:description"
  );
  html = replaceOnce(html, metaTag("property", "og:url"), `<meta property="og:url" content="${url}" />`, "og:url");
  html = replaceOnce(
    html,
    /<div id="root"><\/div>/,
    `<div id="root"><div ${PRERENDERED_ATTRIBUTE}>${content}</div></div>`,
    "empty #root"
  );
  return html;
};

/**
 * Where a page's file goes in dist/. Cloudflare serves "editor.html" at
 * "/editor" (and sends "/editor.html" and "/editor/" there), so the page
 * keeps the address the app's router and its canonical link use.
 */
export const pageFile = (page: Pick<PublicPage, "path">) =>
  page.path === "/" ? "index.html" : `${page.path.replace(/^\//, "")}.html`;

export const sitemapXml = (pages: PublicPage[] = PUBLIC_PAGES) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<!-- The pages a visitor can open without signing in (src/seo/publicPages.ts).",
    "     Everything else sends them to sign in, so it has no place in search results. -->",
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map((page) => `  <url>\n    <loc>${escapeHtml(pageUrl(page))}</loc>\n  </url>`),
    "</urlset>",
    "",
  ].join("\n");
