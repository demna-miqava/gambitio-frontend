import { useEffect } from "react";
import { pageUrl, type PublicPage } from "@/seo/publicPages";

type HeadValues = Pick<PublicPage, "title" | "description"> & { url: string };

const TAGS: { selector: string; attribute: string; value: keyof HeadValues }[] = [
  { selector: 'meta[name="description"]', attribute: "content", value: "description" },
  { selector: 'link[rel="canonical"]', attribute: "href", value: "url" },
  { selector: 'meta[property="og:title"]', attribute: "content", value: "title" },
  { selector: 'meta[property="og:description"]', attribute: "content", value: "description" },
  { selector: 'meta[property="og:url"]', attribute: "content", value: "url" },
];

/**
 * While a public page is on screen, the tab title and the <head> tags say
 * what that page is, and the previous ones come back afterwards. Opened by
 * its address the page already has them (the build writes a file per public
 * page, see scripts/prerender.mjs); this keeps them right when the page is
 * reached by a link inside the app, which is also how a search engine that
 * runs the scripts may get there.
 */
export function usePageMeta(page: PublicPage) {
  useEffect(() => {
    const values: HeadValues = { title: page.title, description: page.description, url: pageUrl(page) };
    const previousTitle = document.title;
    document.title = values.title;
    const restore = TAGS.map(({ selector, attribute, value }) => {
      const tag = document.head.querySelector(selector);
      const previous = tag?.getAttribute(attribute) ?? null;
      tag?.setAttribute(attribute, values[value]);
      return () => {
        if (previous !== null) tag?.setAttribute(attribute, previous);
      };
    });
    return () => {
      document.title = previousTitle;
      for (const undo of restore) undo();
    };
  }, [page]);
}
