import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const WEBSITE_ROOT = resolve(import.meta.dirname, "..");
const DIST_DIR = resolve(WEBSITE_ROOT, "dist");
const DIST_SSR_DIR = resolve(WEBSITE_ROOT, "dist-ssr");

const templateHtml = readFileSync(resolve(DIST_DIR, "index.html"), "utf8");
const ssrEntryUrl = pathToFileURL(resolve(DIST_SSR_DIR, "entry-prerender.js")).href;
const { PRERENDER_ROUTES, renderRoute, applyPrerenderToTemplate } = await import(ssrEntryUrl);

const csrShellHtml = templateHtml.replace(
  /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
  '<meta name="robots" content="noindex, nofollow" />',
);
writeFileSync(resolve(DIST_DIR, "_csr.html"), csrShellHtml, "utf8");

for (const route of PRERENDER_ROUTES) {
  const rendered = renderRoute(route);
  const fullHtml = applyPrerenderToTemplate(templateHtml, rendered);

  if (route === "/") {
    writeFileSync(resolve(DIST_DIR, "index.html"), fullHtml, "utf8");
  } else {
    const slug = route.replace(/^\/+/, "");
    const routeDir = resolve(DIST_DIR, slug);
    mkdirSync(routeDir, { recursive: true });
    writeFileSync(resolve(routeDir, "index.html"), fullHtml, "utf8");
  }
}

rmSync(DIST_SSR_DIR, { recursive: true, force: true });
console.log(`[prerender] generated ${PRERENDER_ROUTES.length} static routes in dist/`);
