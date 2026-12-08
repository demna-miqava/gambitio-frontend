import { describe, expect, it } from "vitest";
import INDEX_HTML from "../../index.html?raw";
import { ENDGAME_EXERCISES } from "@/features/endgames/data/exercises";
import { pageFile, pageHtml, sitemapXml } from "./pageHtml";
import {
  BOARD_EDITOR_PAGE,
  ENDGAMES_PAGE,
  LANDING_PAGE,
  PUBLIC_PAGES,
  SITE_URL,
  normalizePath,
  publicPageForPath,
} from "./publicPages";

// What `vite build` leaves of the entry: the build's script tags don't matter here
const TEMPLATE = INDEX_HTML.replace(/<script type="module"[^>]*><\/script>\s*/, "");

const tagContent = (html: string, pattern: RegExp) => pattern.exec(html)?.[1];

describe("index.html", () => {
  it("says about the home page what LANDING_PAGE says", () => {
    // The file is what the dev server sends, and what the build starts from
    expect(tagContent(INDEX_HTML, /<title>([^<]*)<\/title>/)).toBe(LANDING_PAGE.title);
    expect(tagContent(INDEX_HTML, /<meta\s+name="description"\s+content="([^"]*)"/)).toBe(
      LANDING_PAGE.description
    );
    expect(tagContent(INDEX_HTML, /<meta\s+property="og:title"\s+content="([^"]*)"/)).toBe(LANDING_PAGE.title);
    expect(tagContent(INDEX_HTML, /<meta\s+property="og:description"\s+content="([^"]*)"/)).toBe(
      LANDING_PAGE.description
    );
    expect(tagContent(INDEX_HTML, /<link\s+rel="canonical"\s+href="([^"]*)"/)).toBe(`${SITE_URL}/`);
  });

  it("holds structured data that parses", () => {
    const json = tagContent(INDEX_HTML, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const graph = (JSON.parse(json ?? "") as { "@graph": { "@type": string; name: string }[] })["@graph"];
    expect(graph.map((node) => node["@type"])).toEqual(["WebSite", "Organization", "WebApplication"]);
    expect(graph.every((node) => node.name === "Gambitio")).toBe(true);
  });
});

describe("pageHtml", () => {
  it("gives a page its own title, description and canonical address", () => {
    const html = pageHtml(TEMPLATE, BOARD_EDITOR_PAGE, "<p>the page</p>");
    expect(html).toContain('<html lang="en" data-page="/editor">');
    expect(tagContent(html, /<title>([^<]*)<\/title>/)).toBe(BOARD_EDITOR_PAGE.title);
    expect(tagContent(html, /<meta\s+name="description"\s+content="([^"]*)"/)).toBe(
      BOARD_EDITOR_PAGE.description
    );
    expect(tagContent(html, /<link\s+rel="canonical"\s+href="([^"]*)"/)).toBe(`${SITE_URL}/editor`);
    expect(tagContent(html, /<meta\s+property="og:url"\s+content="([^"]*)"/)).toBe(`${SITE_URL}/editor`);
    expect(tagContent(html, /<meta\s+property="og:title"\s+content="([^"]*)"/)).toBe(BOARD_EDITOR_PAGE.title);
    // Nothing of the home page's is left to contradict them
    expect(html).not.toContain(LANDING_PAGE.title);
    expect(html).not.toContain(LANDING_PAGE.description);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
  });

  it("puts the content in #root, marked as prerendered", () => {
    const html = pageHtml(TEMPLATE, LANDING_PAGE, "<p>the page</p>");
    expect(html).toContain('<div id="root"><div data-prerendered><p>the page</p></div></div>');
    expect(html).toContain('<html lang="en" data-page="/">');
    expect(tagContent(html, /<link\s+rel="canonical"\s+href="([^"]*)"/)).toBe(`${SITE_URL}/`);
  });

  it("escapes what it writes into attributes, and keeps '$' in content as text", () => {
    const page = { ...BOARD_EDITOR_PAGE, title: 'A "quoted" <title> & more', description: "It's $& fine" };
    const html = pageHtml(TEMPLATE, page, "<p>costs $1 or $& more</p>");
    expect(html).toContain("<title>A &quot;quoted&quot; &lt;title&gt; &amp; more</title>");
    expect(html).toContain('<meta name="description" content="It\'s $&amp; fine" />');
    expect(html).toContain("<p>costs $1 or $& more</p>");
  });

  it("stops the build when index.html no longer has a tag it rewrites", () => {
    expect(() => pageHtml(TEMPLATE.replace(/<link\s+rel="canonical"[^>]*>/, ""), ENDGAMES_PAGE, "")).toThrow(
      /canonical/
    );
    expect(() => pageHtml(TEMPLATE.replace('<div id="root"></div>', '<div id="app"></div>'), ENDGAMES_PAGE, "")).toThrow(
      /#root/
    );
    // Twice is as wrong as never: a second canonical link would stay the home page's
    expect(() =>
      pageHtml(TEMPLATE.replace("</head>", '<link rel="canonical" href="https://x.test/" /></head>'), ENDGAMES_PAGE, "")
    ).toThrow(/canonical/);
  });
});

describe("the public pages", () => {
  it("each get a file Cloudflare serves at the page's own address", () => {
    expect(PUBLIC_PAGES.map(pageFile)).toEqual(["index.html", "editor.html", "coordinates.html", "endgames.html"]);
  });

  it("are all in the sitemap, and nothing else is", () => {
    const urls = [...sitemapXml().matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
    expect(urls).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/editor`,
      `${SITE_URL}/coordinates`,
      `${SITE_URL}/endgames`,
    ]);
  });

  it("have a title and a description of a length search results show", () => {
    for (const page of PUBLIC_PAGES) {
      expect(page.title).toContain("Gambitio");
      expect(page.title.length).toBeLessThanOrEqual(65);
      expect(page.description.length).toBeGreaterThanOrEqual(110);
      expect(page.description.length).toBeLessThanOrEqual(170);
    }
    expect(new Set(PUBLIC_PAGES.map((page) => page.title)).size).toBe(PUBLIC_PAGES.length);
    expect(new Set(PUBLIC_PAGES.map((page) => page.description)).size).toBe(PUBLIC_PAGES.length);
  });

  it("count the endgame exercises there are", () => {
    // The number is written out in the copy (the data is too big to import there)
    const count = `${ENDGAME_EXERCISES.length} `;
    expect(ENDGAMES_PAGE.title).toContain(count);
    expect(ENDGAMES_PAGE.description).toContain(count);
  });

  it("are found by their address as the router matches it", () => {
    expect(normalizePath("/Editor/")).toBe("/editor");
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("")).toBe("/");
    expect(publicPageForPath("/editor/")).toBe(BOARD_EDITOR_PAGE);
    expect(publicPageForPath("/")).toBe(LANDING_PAGE);
    expect(publicPageForPath("/home")).toBeUndefined();
    expect(publicPageForPath("/endgames/lucena")).toBeUndefined();
  });
});
