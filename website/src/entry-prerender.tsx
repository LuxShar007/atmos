import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { Analytics } from "@vercel/analytics/react";
import {
  App,
  PRERENDER_ROUTES,
  ROUTE_SEO,
  SITE_ORIGIN,
  routeFromPathname,
  routePath,
} from "./App";

export { PRERENDER_ROUTES };

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export interface PrerenderedRouteResult {
  pathname: string;
  html: string;
  title: string;
  description: string;
  canonicalUrl: string;
  ogImage: string;
  robots: string;
}

export function renderRoute(pathname: string): PrerenderedRouteResult {
  const route = routeFromPathname(pathname);
  const seo = ROUTE_SEO[route];
  const canonicalPath = route === "not-found" ? pathname : routePath(route);
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const ogImage = `${SITE_ORIGIN}/screenshots/home.png`;
  const robots = seo.robots ?? "index, follow";

  const html = renderToString(
    <StrictMode>
      <App initialPathname={pathname} />
      <Analytics />
    </StrictMode>,
  );

  return {
    pathname,
    html,
    title: seo.title,
    description: seo.description,
    canonicalUrl,
    ogImage,
    robots,
  };
}

export function applyPrerenderToTemplate(templateHtml: string, result: PrerenderedRouteResult): string {
  const titleEsc = escapeHtmlAttr(result.title);
  const descEsc = escapeHtmlAttr(result.description);
  const canonicalEsc = escapeHtmlAttr(result.canonicalUrl);
  const imageEsc = escapeHtmlAttr(result.ogImage);
  const robotsEsc = escapeHtmlAttr(result.robots);

  let output = templateHtml;
  output = output.replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`);
  output = output.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${descEsc}" />`,
  );
  output = output.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonicalEsc}" />`,
  );
  output = output.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${robotsEsc}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonicalEsc}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${titleEsc}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${descEsc}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${imageEsc}" />`,
  );
  output = output.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${titleEsc}" />`,
  );
  output = output.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${descEsc}" />`,
  );
  output = output.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${imageEsc}" />`,
  );
  output = output.replace(
    /<div id="root"><\/div>/i,
    `<div id="root">${result.html}</div>`,
  );

  return output;
}
