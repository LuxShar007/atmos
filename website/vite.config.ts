import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const PRERENDER_SLUGS = new Set([
  "features",
  "peach",
  "gallery",
  "download",
  "docs",
  "contact",
  "privacy",
  "terms",
  "refunds",
  "cookies",
]);

const CSR_SLUGS = new Set(["manage", "welcome"]);

function previewCleanPrerenderPlugin(): Plugin {
  return {
    name: "atmos-preview-clean-prerender",
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url || (req.method && req.method !== "GET" && req.method !== "HEAD")) {
          next();
          return;
        }
        const queryIndex = req.url.indexOf("?");
        const rawPath = queryIndex >= 0 ? req.url.slice(0, queryIndex) : req.url;
        const search = queryIndex >= 0 ? req.url.slice(queryIndex) : "";
        const normalized = rawPath.length > 1 && rawPath.endsWith("/") ? rawPath.slice(0, -1) : rawPath;
        const slug = normalized.startsWith("/") ? normalized.slice(1) : normalized;

        if (PRERENDER_SLUGS.has(slug)) {
          req.url = `/${slug}/index.html${search}`;
        } else if (CSR_SLUGS.has(slug)) {
          req.url = `/_csr.html${search}`;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), previewCleanPrerenderPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  build: {
    sourcemap: false,
  },
});
