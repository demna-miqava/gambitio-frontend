import { describe, expect, it } from "vitest";
import script from "../../public/theme-init.js?raw";
import { mayBeSignedIn } from "@/utils/sessionHint";
import { normalizePath } from "@/seo/publicPages";

/** Runs the pre-paint script on a page whose storage answers with `read` and whose system theme is dark or not */
const run = (read: (key: string) => string | null, systemDark: boolean) => {
  const classes: string[] = [];
  const root = {
    classList: { add: (name: string) => classes.push(name) },
    dataset: {} as Record<string, string>,
    // A file with no page written into it (see the prerender tests below)
    getAttribute: () => null,
    setAttribute: () => {},
  };
  const meta = { content: "" };
  new Function("localStorage", "window", "document", script)(
    { getItem: read },
    { matchMedia: () => ({ matches: systemDark }) },
    {
      documentElement: root,
      querySelector: () => ({ setAttribute: (_name: string, value: string) => (meta.content = value) }),
    }
  );
  return {
    dark: classes.includes("dark"),
    palette: root.dataset.palette,
    boardTheme: root.dataset.boardTheme,
    themeColor: meta.content,
  };
};

const stored = (values: Record<string, string>) => (key: string) => values[key] ?? null;

describe("theme-init.js", () => {
  it("applies the saved theme, palette, and board theme", () => {
    expect(run(stored({ theme: '"dark"', palette: '"walnut"', boardTheme: '"espresso"' }), false)).toEqual({
      dark: true,
      palette: "walnut",
      boardTheme: "espresso",
      themeColor: "#15100c",
    });
    expect(run(stored({ theme: '"dark"', palette: '"midnight"', boardTheme: '"obsidian"' }), false)).toEqual({
      dark: true,
      palette: "midnight",
      boardTheme: "obsidian",
      themeColor: "#0c1117",
    });
    expect(run(stored({ theme: '"light"', palette: '"club"', boardTheme: '"moss"' }), true)).toEqual({
      dark: false,
      palette: "club",
      boardTheme: "moss",
      themeColor: "#f7f4ee",
    });
    expect(run(stored({ theme: '"light"' }), true)).toEqual({
      dark: false,
      palette: "emerald",
      boardTheme: undefined,
      themeColor: "#f4f4f4",
    });
  });

  it("follows the system theme when storage can't be read", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    expect(run(blocked, true)).toEqual({
      dark: true,
      palette: "emerald",
      boardTheme: undefined,
      themeColor: "#101010",
    });
  });

  it("keeps a good value when the other one is damaged", () => {
    expect(run(stored({ theme: "dark", palette: '"walnut"' }), true)).toEqual({
      dark: true,
      palette: "walnut",
      boardTheme: undefined,
      themeColor: "#15100c",
    });
    expect(run(stored({ theme: '"dark"', palette: "{oops", boardTheme: '"unknown"' }), false)).toEqual({
      dark: true,
      palette: "emerald",
      boardTheme: undefined,
      themeColor: "#101010",
    });
  });
});

/**
 * Runs public/theme-init.js against a fake page; returns what it left on
 * <html data-prerender>. `page` is the file's <html data-page>.
 */
const prerenderAfter = ({
  page,
  pathname,
  cookie = "",
}: {
  page: string | null;
  pathname: string;
  cookie?: string;
}): string | undefined => {
  const attributes: Record<string, string> = {};
  const document = {
    cookie,
    documentElement: {
      classList: { add: () => {} },
      dataset: {},
      getAttribute: (name: string) => (name === "data-page" ? page : null),
      setAttribute: (name: string, value: string) => {
        attributes[name] = value;
      },
    },
    querySelector: () => ({ setAttribute: () => {} }),
  };
  const window = { matchMedia: () => ({ matches: false }) };
  const localStorage = { getItem: () => null };
  new Function("document", "window", "localStorage", "location", script)(document, window, localStorage, {
    pathname,
  });
  return attributes["data-prerender"];
};

describe("theme-init.js and the prerendered page", () => {
  it("leaves the page on when the address is the page's own", () => {
    expect(prerenderAfter({ page: "/", pathname: "/" })).toBeUndefined();
    expect(prerenderAfter({ page: "/editor", pathname: "/editor" })).toBeUndefined();
    // As the router matches: any case, with or without a trailing slash
    expect(prerenderAfter({ page: "/editor", pathname: "/Editor/" })).toBeUndefined();
  });

  it("turns it off at any other address, which gets the landing page's file", () => {
    expect(prerenderAfter({ page: "/", pathname: "/signin" })).toBe("off");
    expect(prerenderAfter({ page: "/", pathname: "/share/aB3dE6gH9jK2mN" })).toBe("off");
    expect(prerenderAfter({ page: "/", pathname: "/editor/extra" })).toBe("off");
  });

  it("turns it off for a browser that looks signed in", () => {
    expect(prerenderAfter({ page: "/", pathname: "/", cookie: "__client_uat=1796659295" })).toBe("off");
    expect(
      prerenderAfter({ page: "/editor", pathname: "/editor", cookie: "theme=dark; __client_uat_aB3=1796659295" })
    ).toBe("off");
    expect(prerenderAfter({ page: "/", pathname: "/", cookie: "__client_uat=0; __client_uat_aB3=0" })).toBeUndefined();
  });

  it("does nothing in a file with no page in it (the dev server's)", () => {
    expect(prerenderAfter({ page: null, pathname: "/signin" })).toBeUndefined();
  });

  it("reads the cookie and the path as the app does", () => {
    const cookies = [
      "",
      "__client_uat=0",
      "__client_uat=1796659295",
      "theme=dark;__client_uat=0; __client_uat_aB3dE6gH=1796659295",
      "my__client_uat=1796659295; other=__client_uat=1",
      "__client_uat=",
    ];
    for (const cookie of cookies) {
      expect(prerenderAfter({ page: "/", pathname: "/", cookie }) === "off").toBe(mayBeSignedIn(cookie));
    }
    for (const pathname of ["/", "/editor", "/Editor/", "/EDITOR//", "/editor/x", "/coordinates"]) {
      expect(prerenderAfter({ page: "/editor", pathname }) === undefined).toBe(
        normalizePath(pathname) === "/editor"
      );
    }
  });
});
