/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { parsePublishableKey } from "@clerk/shared/keys";
import { clerkJsScriptUrl } from "@clerk/shared/loadClerkJsScript";

/**
 * Hints the browser to connect to Clerk's Frontend API and start downloading
 * clerk.browser.js as soon as index.html arrives, in parallel with the app
 * bundle. Without this, @clerk/clerk-react only injects the script after
 * React mounts <ClerkProvider>, adding a full cold round-trip before Clerk
 * can even begin hydrating the session.
 */
function clerkHeadHints(publishableKey: string | undefined): Plugin {
  const parsed = publishableKey ? parsePublishableKey(publishableKey) : null;
  const tags: HtmlTagDescriptor[] =
    publishableKey && parsed?.frontendApi
      ? [
          // No crossorigin here: this warms the connection Clerk's API calls
          // use (/v1/client, sent with cookies). Requests without credentials
          // go over a separate connection, which the preload below opens
          {
            tag: "link",
            attrs: {
              rel: "preconnect",
              href: `https://${parsed.frontendApi}`,
            },
            injectTo: "head",
          },
          {
            tag: "link",
            attrs: {
              rel: "preload",
              href: clerkJsScriptUrl({ publishableKey }),
              as: "script",
              crossorigin: "anonymous",
            },
            injectTo: "head",
          },
        ]
      : [];

  return {
    name: "clerk-head-hints",
    transformIndexHtml() {
      return tags;
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "VITE_");
  return {
    plugins: [react(), tailwindcss(), clerkHeadHints(env.VITE_CLERK_PUBLISHABLE_KEY)],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    // With VITE_API_BASE_URL / VITE_WS_BASE_URL left empty the app calls its own
    // origin (/api), as it does on Cloudflare. The dev server forwards those
    // requests and sockets to the local backend, so a phone on the LAN works
    // without knowing the Mac's current IP.
    server: {
      proxy: {
        "/api": {
          target: process.env.API_PROXY_TARGET ?? "http://localhost:8080",
          ws: true,
        },
      },
    },
    test: {
      // Tests skip CSS by default (imports come back empty); the share-GIF
      // tests read the piece images out of the first with ?raw, and the
      // board highlight test reads the order of the rules in the second
      css: { include: [/chessground\.merida\.css/, /src\/index\.css/] },
    },
    build: {
      rollupOptions: {
        output: {
          // Long-lived vendor code in its own cacheable chunks, so a deploy that
          // only changes app code doesn't make users re-download React or Clerk
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//.test(id)) return "react";
            if (id.includes("node_modules/@clerk/")) return "clerk";
          },
        },
      },
    },
  };
});
