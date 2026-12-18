import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ATMOS_SCREENSHOTS, WINDOWS_INSTALL_CONFIG } from "./config/atmosMedia";
import {
  PRERENDER_ROUTES,
  applyPrerenderToTemplate,
  renderRoute,
} from "./entry-prerender";

const WEBSITE_ROOT = resolve(__dirname, "..");

describe("Atmos Website Phase 1 SEO & Image Foundation", () => {
  it("provides a valid robots.txt and sitemap.xml without /manage or tokens", () => {
    const robots = readFileSync(resolve(WEBSITE_ROOT, "public/robots.txt"), "utf8");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Sitemap: https://a5mos.studio/sitemap.xml");
    expect(robots).not.toContain("a5mosstdio.vercel.app");

    const sitemap = readFileSync(resolve(WEBSITE_ROOT, "public/sitemap.xml"), "utf8");
    expect(sitemap).toContain("<urlset");
    expect(sitemap).toContain("https://a5mos.studio/</loc>");
    expect(sitemap).toContain("https://a5mos.studio/features</loc>");
    expect(sitemap).toContain("https://a5mos.studio/peach</loc>");
    expect(sitemap).toContain("https://a5mos.studio/docs</loc>");
    expect(sitemap).not.toContain("a5mosstdio.vercel.app");
    expect(sitemap).not.toContain("atmos-website-mu.vercel.app");
    expect(sitemap).not.toContain("/manage");
    expect(sitemap).not.toContain("token=");
  });

  it("configures vercel.json with canonical host redirect, explicit SPA rewrites, and 404.html fallback", () => {
    const vercel = JSON.parse(readFileSync(resolve(WEBSITE_ROOT, "vercel.json"), "utf8")) as {
      redirects?: Array<{ destination: string; permanent: boolean }>;
      rewrites?: Array<{ source: string; destination: string }>;
    };
    expect(vercel.redirects?.[0]?.destination).toBe("https://a5mos.studio/$1");
    expect(vercel.redirects?.[0]?.permanent).toBe(true);
    expect(vercel.redirects?.every((r) => r.destination === "https://a5mos.studio/$1" && r.permanent)).toBe(true);
    expect(WINDOWS_INSTALL_CONFIG.status).toBe("coming-soon");

    const rewrites = vercel.rewrites ?? [];
    expect(rewrites.length).toBeGreaterThanOrEqual(2);

    const routeRegexes = rewrites.map((rule) => {
      const pattern = rule.source.replace(/\//g, "\\/");
      return new RegExp(`^${pattern}$`);
    });
    const matchesSpaRewrite = (path: string) => routeRegexes.some((re) => re.test(path));

    const publicRoutes = [
      "/features",
      "/peach",
      "/manage",
      "/welcome",
      "/gallery",
      "/download",
      "/docs",
      "/privacy",
      "/cookies",
      "/terms",
      "/refunds",
      "/contact",
    ];
    for (const path of publicRoutes) {
      expect(matchesSpaRewrite(path)).toBe(true);
      expect(matchesSpaRewrite(`${path}/`)).toBe(true);
    }

    expect(matchesSpaRewrite("/unknown")).toBe(false);
    expect(matchesSpaRewrite("/features/extra")).toBe(false);
    expect(matchesSpaRewrite("/api/peach/config")).toBe(false);
    expect(matchesSpaRewrite("/robots.txt")).toBe(false);
    expect(matchesSpaRewrite("/sitemap.xml")).toBe(false);
    expect(matchesSpaRewrite("/screenshots/home.webp")).toBe(false);

    const notFoundHtml = readFileSync(resolve(WEBSITE_ROOT, "public/404.html"), "utf8");
    expect(notFoundHtml).toContain('name="robots" content="noindex, nofollow"');
    expect(notFoundHtml).toContain("Page not found");
  });

  it("prerenders all 11 public routes with unique SEO metadata, OG/Twitter tags, and route content", () => {
    const templateHtml = readFileSync(resolve(WEBSITE_ROOT, "index.html"), "utf8");
    const expectedMarkers: Record<string, RegExp> = {
      "/": /Your desktop\.[\s\S]*More alive\./i,
      "/features": /Designed for how Windows feels\./i,
      "/peach": /Atmos Free &amp; Atmos Peach\./i,
      "/gallery": /Atmos in focus\./i,
      "/download": /Atmos for Windows/i,
      "/docs": /Documentation/i,
      "/contact": /Contact &amp; Business Details/i,
      "/privacy": /Privacy Policy \(India DPDP Act, 2023\)/i,
      "/terms": /Terms of Service/i,
      "/refunds": /Refund Policy/i,
      "/cookies": /Cookie Policy/i,
    };

    const titles = new Set<string>();
    const descriptions = new Set<string>();

    expect(PRERENDER_ROUTES).toHaveLength(11);
    for (const route of PRERENDER_ROUTES) {
      const rendered = renderRoute(route);
      const html = applyPrerenderToTemplate(templateHtml, rendered);

      titles.add(rendered.title);
      descriptions.add(rendered.description);

      expect(rendered.html.length).toBeGreaterThan(500);
      expect(rendered.html).toMatch(expectedMarkers[route]!);
      expect(html).toContain(`<html lang="en"`);
      expect(html).toContain(`<title>${rendered.title.replace(/&/g, "&amp;")}</title>`);
      expect(html).toContain(`<link rel="canonical" href="https://a5mos.studio${route}" />`);
      expect(html).toContain(`<meta name="robots" content="index, follow" />`);
      expect(html).toContain(`<meta property="og:url" content="https://a5mos.studio${route}" />`);
      expect(html).toContain(`<meta property="og:image" content="https://a5mos.studio/screenshots/home.png" />`);
      expect(html).toContain(`<meta name="twitter:card" content="summary_large_image" />`);
      expect(html).not.toContain("a5mosstdio.vercel.app");
      expect(html).not.toContain("atmos-website-mu.vercel.app");
      expect(html).not.toContain('<div id="root"></div>');
    }

    expect(titles.size).toBe(11);
    expect(descriptions.size).toBe(11);
  });

  it("includes canonical, OG/Twitter absolute image, and JSON-LD in index.html without retired copy", () => {
    const html = readFileSync(resolve(WEBSITE_ROOT, "index.html"), "utf8");
    expect(html).toContain('<link rel="canonical" href="https://a5mos.studio/" />');
    expect(html).toContain('content="https://a5mos.studio/screenshots/home.png"');
    expect(html).not.toContain("a5mosstdio.vercel.app");
    expect(html).toContain('type="application/ld+json"');
    expect(html).not.toMatch(/Alive motion/i);
  });

  it("references curated 1920x1080 WebP screenshots while preserving all 8 original PNGs", () => {
    expect(ATMOS_SCREENSHOTS).toHaveLength(3);
    const ids = new Set(ATMOS_SCREENSHOTS.map((item) => item.id));
    expect(ids.size).toBe(3);

    for (const item of ATMOS_SCREENSHOTS) {
      expect(item.width).toBe(1920);
      expect(item.height).toBe(1080);
      expect(item.src).toMatch(/^\/screenshots\/[a-z]+\.webp$/);
      expect(item.fallbackSrc).toMatch(/^\/screenshots\/[a-z]+\.png$/);
      expect(existsSync(resolve(WEBSITE_ROOT, "public", item.src.slice(1)))).toBe(true);
      expect(existsSync(resolve(WEBSITE_ROOT, "public", item.fallbackSrc.slice(1)))).toBe(true);
    }

    const originalNames = [
      "atmosphere",
      "companion",
      "home",
      "lyrics",
      "pulse",
      "settings",
      "studio",
      "widgets",
    ];
    for (const name of originalNames) {
      expect(existsSync(resolve(WEBSITE_ROOT, `public/screenshots/${name}.png`))).toBe(true);
    }
  });
});
