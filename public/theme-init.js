// Applies the saved (or system) theme and palette before first paint to avoid
// a flash. Loaded synchronously (no async/defer/module) from <head> in
// index.html, right after the theme-color meta tag it updates. A separate
// file rather than an inline script so the Content-Security-Policy
// (public/_headers) needs no 'unsafe-inline' or hash for scripts.
// Not bundled by Vite: plain ES5 so it runs in any browser that loads the page.
(function () {
  // Each value on its own: storage that is blocked, or one damaged value,
  // still leaves the system theme and the other value to apply
  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (e) {
      return null;
    }
  }
  try {
    var stored = read("theme");
    var dark =
      stored === "dark" ||
      (stored !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
    // Page backgrounds per theme, as in src/constants/palettes.ts (any other
    // stored palette falls back to emerald)
    var backgrounds = {
      emerald: ["#f4f4f4", "#101010"],
      club: ["#f7f4ee", "#0c120e"],
      ink: ["#f6f3f0", "#13110f"],
      midnight: ["#f1f4f7", "#0c1117"],
      fjord: ["#f1f5f8", "#0c1218"],
      walnut: ["#f8f3ee", "#15100c"],
    };
    var palette = read("palette");
    if (!Object.prototype.hasOwnProperty.call(backgrounds, palette)) palette = "emerald";
    document.documentElement.dataset.palette = palette;
    document
      .querySelector('meta[name="theme-color"]')
      .setAttribute("content", backgrounds[palette][dark ? 1 : 0]);
    var boardThemes = {
      wood: 1,
      slate: 1,
      forest: 1,
      ocean: 1,
      sand: 1,
      moss: 1,
      clay: 1,
      obsidian: 1,
      cobalt: 1,
      espresso: 1,
    };
    var boardTheme = read("boardTheme");
    if (Object.prototype.hasOwnProperty.call(boardThemes, boardTheme)) {
      document.documentElement.dataset.boardTheme = boardTheme;
    }
    var pieceSets = { merida: 1, cburnett: 1, alpha: 1, neo: 1 };
    var pieceSet = read("pieceSet");
    if (Object.prototype.hasOwnProperty.call(pieceSets, pieceSet)) {
      document.documentElement.dataset.pieceSet = pieceSet;
    }
  } catch (e) {}

  // The file for this address may come with a page already in it, written at
  // build time (scripts/prerender.mjs; <html data-page> names the page). It
  // is hidden (index.css) when it isn't what this visit will show: another
  // address got this file (every address without a file of its own gets the
  // landing page's), or the browser looks signed in and is about to get the
  // app. The cookie is read as src/utils/sessionHint.ts reads it, and the
  // path compared as normalizePath in src/seo/publicPages.ts does: keep them
  // in step. Tested in src/context/themeInit.test.ts.
  try {
    var html = document.documentElement;
    var page = html.getAttribute("data-page");
    if (page !== null) {
      var path = location.pathname.replace(/\/+$/, "").toLowerCase() || "/";
      var signedIn = false;
      var cookies = document.cookie.split(";");
      for (var i = 0; i < cookies.length; i++) {
        var pair = cookies[i].replace(/^\s+|\s+$/g, "").split("=");
        var value = pair[1] || "";
        if (pair[0].indexOf("__client_uat") === 0 && value !== "" && value !== "0") signedIn = true;
      }
      if (page !== path || signedIn) html.setAttribute("data-prerender", "off");
    }
  } catch (e) {
    // Can't tell: better an empty page for a moment than the wrong one
    document.documentElement.setAttribute("data-prerender", "off");
  }
})();
