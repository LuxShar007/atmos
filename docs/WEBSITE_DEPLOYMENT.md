# Atmos — Website Deployment (Cloudflare Pages)

The Atmos website lives in `website/` (React 19, TypeScript, Vite, Tailwind CSS v4) and fetches live published stable releases and changelogs from `LuxShar007/atmos-releases`.

## 1. Cloudflare Pages Build Settings

In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:

| Setting | Value |
| --- | --- |
| **Source Repository** | `LuxShar007/atmos` |
| **Production branch** | `main` |
| **Framework preset** | `Vite` |
| **Root directory** | `website` |
| **Build command** | `npm run build` *(or `npm ci && npm run build`)* |
| **Build output directory** | `dist` |
| **Node.js version** | `22` (`NODE_VERSION=22`) |

> Do **not** deploy using `wrangler` Workers commands. `website/` is a static Vite SPA.

## 2. Optional Environment Variables
- `VITE_GITHUB_OWNER` (default: `LuxShar007`)
- `VITE_GITHUB_REPO` (default: `atmos`)
- `VITE_RELEASES_REPO` (default: `atmos-releases`)

## 3. SPA Routing & Release Integrity
- `website/public/_redirects` (`/* /index.html 200`) handles direct navigation and refresh on `/features`, `/gallery`, `/download`, `/changelog`, `/docs`, `/privacy`, and `/open-source`.
- Only published non-draft, non-prerelease releases from `LuxShar007/atmos-releases` appear in the primary Download and Stable Changelog views; missing assets render an explicit unavailable state rather than broken fallback links.
