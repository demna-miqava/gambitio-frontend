// Run by `npm run build`, after `vite build`: writes an HTML file for every
// page a visitor can open without signing in (src/seo/publicPages.ts), with
// the page's own <title>, description and canonical address and its content
// already in it, and the sitemap that lists them.
//
// Why: the site is a single-page app, so without this every address gets the
// same empty index.html. A search engine then has to run the scripts to see
// anything, and every page tells it that it is a copy of the home page.
//
// How: src/prerender.tsx is bundled for Node with the app's own Vite config
// (so "@/..." imports, JSX and CSS imports work as they do in the app) and
// asked for the files, which go into dist/ over what `vite build` put there.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = path.join(root, "dist");
// Inside node_modules: ignored by git, and the bundle finds react there
const bundleDir = path.join(root, "node_modules", ".prerender");

await build({
  root,
  logLevel: "warn",
  build: {
    ssr: "src/prerender.tsx",
    outDir: bundleDir,
    emptyOutDir: true,
    copyPublicDir: false,
  },
});

const { prerender } = await import(pathToFileURL(path.join(bundleDir, "prerender.js")).href);
const template = await readFile(path.join(dist, "index.html"), "utf8");
const files = prerender(template);
for (const { file, contents } of files) {
  const target = path.join(dist, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents);
}
await rm(bundleDir, { recursive: true, force: true });
console.log(`prerendered ${files.map(({ file }) => file).join(", ")}`);
