import { describe, expect, it, vi } from "vitest";
import SOURCE from "../../../public/sw.js?raw";

const ORIGIN = "https://gambitio.example";

type Listener = (event: unknown) => void;

/** Runs public/sw.js against a fake worker scope; returns what a click opens. */
const openedForClick = async (url: unknown): Promise<string | undefined> => {
  const listeners: Record<string, Listener> = {};
  let opened: string | undefined;
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (path: string) => {
        opened = path;
      },
    },
  };
  // The worker script with its globals stubbed (it only uses self, navigator and URL)
  new Function("self", "navigator", SOURCE)(self, { userAgent: "Chrome" });
  let done: Promise<unknown> = Promise.resolve();
  listeners.notificationclick({
    notification: { close: () => {}, data: { url, tag: "" } },
    waitUntil: (promise: Promise<unknown>) => {
      done = promise;
    },
  });
  await done;
  return opened;
};

describe("service worker notification links", () => {
  it("opens paths inside the app", async () => {
    expect(await openedForClick("/game/12")).toBe("/game/12");
    expect(await openedForClick("/profile/3/stats?x=1#top")).toBe("/profile/3/stats?x=1#top");
  });

  it("sends anything else to the home page", async () => {
    for (const url of [
      "/\\evil.com",
      "/\\/evil.com",
      "//evil.com",
      "https://evil.com/",
      "javascript:alert(1)",
      "/\t/evil.com",
      "/\n/evil.com",
      "/game/1\u0000",
      "game/12",
      "",
      42,
      undefined,
    ]) {
      expect(await openedForClick(url)).toBe("/home");
    }
  });
});

/** Runs public/sw.js with a one-entry cache and a counting network; answers a GET for `path`. */
const fetchThroughWorker = async (path: string, cachedBody: string | null, networkBody: string | null) => {
  const listeners: Record<string, Listener> = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const stored = new Map<string, Response>();
  if (cachedBody !== null) stored.set(`${ORIGIN}${path}`, new Response(cachedBody));
  const cache = {
    match: async (request: Request) => stored.get(request.url)?.clone(),
    put: async (request: Request, response: Response) => {
      stored.set(request.url, response);
    },
  };
  let networkCalls = 0;
  const network = async () => {
    networkCalls += 1;
    if (networkBody === null) throw new TypeError("offline");
    return new Response(networkBody);
  };
  new Function("self", "navigator", "caches", "fetch", SOURCE)(
    self,
    { userAgent: "Chrome" },
    { open: async () => cache, keys: async () => [] },
    network
  );
  let answer: Promise<Response> | undefined;
  const pending: Promise<unknown>[] = [];
  listeners.fetch({
    request: new Request(`${ORIGIN}${path}`),
    respondWith: (response: Promise<Response>) => {
      answer = response;
    },
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
  });
  const served = answer ? await (await answer).text() : undefined;
  // Background work may queue more (the cache write follows the download)
  for (let i = 0; i < pending.length; i++) await pending[i];
  return { served, networkCalls, nowCached: await stored.get(`${ORIGIN}${path}`)?.clone().text() };
};

describe("service worker offline cache", () => {
  it("keeps hashed bundles and the engine without asking again", async () => {
    for (const path of ["/assets/index-abc123.js", "/stockfish-17.1-lite-single-03e3232.wasm"]) {
      expect(await fetchThroughWorker(path, "old", "new")).toEqual({
        served: "old",
        networkCalls: 0,
        nowCached: "old",
      });
    }
  });

  it("serves files that keep their name from the cache and refreshes them for next time", async () => {
    for (const path of ["/theme-init.js", "/manifest.webmanifest", "/logo-mark.svg", "/sounds/move.mp3"]) {
      expect(await fetchThroughWorker(path, "old", "new")).toEqual({
        served: "old",
        networkCalls: 1,
        nowCached: "new",
      });
    }
  });

  it("keeps the cached copy when the refresh fails", async () => {
    expect(await fetchThroughWorker("/theme-init.js", "old", null)).toEqual({
      served: "old",
      networkCalls: 1,
      nowCached: "old",
    });
  });

  it("fetches and stores what it hasn't seen", async () => {
    expect(await fetchThroughWorker("/theme-init.js", null, "new")).toEqual({
      served: "new",
      networkCalls: 1,
      nowCached: "new",
    });
  });

  it("leaves API calls and the worker script to the network", async () => {
    for (const path of ["/api/settings", "/sw.js"]) {
      expect((await fetchThroughWorker(path, "old", "new")).served).toBeUndefined();
    }
  });
});

/** Runs public/sw.js and opens a page through it (a navigation request). */
const openPage = async (options: {
  /** What the browser fetched while the worker started (navigation preload) */
  preloaded?: Promise<Response | undefined>;
  network: string | null;
  cachedShell?: string;
}) => {
  const listeners: Record<string, Listener> = {};
  const enablePreload = vi.fn(async () => {});
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
    registration: { navigationPreload: { enable: enablePreload } },
  };
  const stored = new Map<string, Response>();
  if (options.cachedShell !== undefined) stored.set("/index.html", new Response(options.cachedShell));
  const keyOf = (request: { url: string } | string) => (typeof request === "string" ? request : request.url);
  const cache = {
    match: async (request: { url: string } | string) => stored.get(keyOf(request))?.clone(),
    put: async (request: { url: string } | string, response: Response) => {
      stored.set(keyOf(request), response);
    },
  };
  let networkCalls = 0;
  const network = async () => {
    networkCalls += 1;
    if (options.network === null) throw new TypeError("offline");
    return new Response(options.network, { headers: { "content-type": "text/html" } });
  };
  new Function("self", "navigator", "caches", "fetch", SOURCE)(
    self,
    { userAgent: "Chrome" },
    { open: async () => cache, keys: async () => [] },
    network
  );
  let activated: Promise<unknown> = Promise.resolve();
  listeners.activate({
    waitUntil: (promise: Promise<unknown>) => {
      activated = promise;
    },
  });
  await activated;
  let answer: Promise<Response> | undefined;
  listeners.fetch({
    request: { method: "GET", mode: "navigate", url: `${ORIGIN}/home` },
    preloadResponse: options.preloaded ?? Promise.resolve(undefined),
    respondWith: (response: Promise<Response>) => {
      answer = response;
    },
    waitUntil: () => {},
  });
  return { served: await (await answer!).text(), networkCalls, enablePreload };
};

const htmlResponse = (body: string) => new Response(body, { headers: { "content-type": "text/html" } });

describe("service worker opening a page", () => {
  it("lets the browser fetch the page while the worker starts", async () => {
    const { enablePreload } = await openPage({ network: "net" });
    expect(enablePreload).toHaveBeenCalledTimes(1);
  });

  it("serves the page the browser already fetched, without asking again", async () => {
    const page = await openPage({ preloaded: Promise.resolve(htmlResponse("preloaded")), network: "net" });
    expect(page.served).toBe("preloaded");
    expect(page.networkCalls).toBe(0);
  });

  it("fetches the page itself where the browser has no preload", async () => {
    const page = await openPage({ network: "net" });
    expect(page.served).toBe("net");
    expect(page.networkCalls).toBe(1);
  });

  it("falls back to the saved app shell when offline", async () => {
    const page = await openPage({
      preloaded: Promise.reject(new TypeError("offline")),
      network: null,
      cachedShell: "shell",
    });
    expect(page.served).toBe("shell");
  });
});
