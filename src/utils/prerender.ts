/**
 * The pages a search engine may list (src/seo/publicPages.ts) are sent by
 * the server with their content already in #root, written at build time by
 * scripts/prerender.mjs. The app takes it over when it starts.
 *
 * public/theme-init.js, which runs before the first paint, turns that
 * content off ("data-prerender=off" on <html>, hidden in index.css) when it
 * is not what this visit will show: the address is another page's (every
 * address without a file of its own gets the landing page's file), or the
 * browser looks signed in and is about to get the app instead.
 */

/** Marks the prerendered content inside #root */
export const PRERENDERED_ATTRIBUTE = "data-prerendered";

/** The visitor is looking at prerendered content right now. */
export const prerenderIsShown = (root: Element, html: HTMLElement = document.documentElement) =>
  root.querySelector(`[${PRERENDERED_ATTRIBUTE}]`) !== null && html.dataset.prerender !== "off";

/** Don't keep a page that can't be used on screen for ever on a bad connection */
const TAKEOVER_TIMEOUT_MS = 10_000;

/**
 * Resolves once `ready` has (the page's code is here), or after a while
 * either way. Rendering before that would replace the page the visitor is
 * reading with a loader until the code arrives.
 */
export const whenReadyToTakeOver = (ready: Promise<unknown>, timeoutMs = TAKEOVER_TIMEOUT_MS) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    void ready.finally(() => {
      clearTimeout(timer);
      resolve();
    });
  });
