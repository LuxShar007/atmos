# Atmos — Website Deployment (Cloudflare Pages)

The Atmos product website lives in `website/` (React, TypeScript, Vite, Tailwind CSS) and is configured for static Git-based deployment on **Cloudflare Pages**.

## 1. Cloudflare Pages Build Settings

In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:

| Setting | Value |
| --- | --- |
| **Repository** | `LuxShar007/atmos` |
| **Production branch** | `main` |
| **Framework preset** | `Vite` |
| **Root directory** | `website` |
| **Build command** | `npm run build` *(or `npm ci && npm run build`)* |
| **Build output directory** | `dist` |
| **Node.js version** | `22` (`NODE_VERSION=22`) |

> Do **not** deploy using `wrangler` Workers commands; `website/` is a static Vite SPA.

## 2. Environment Variables (Optional Overrides)

Defaults point to `LuxShar007/atmos` (source) and `LuxShar007/atmos-releases` (public downloads). To override:
- `VITE_GITHUB_OWNER` (default: `LuxShar007`)
- `VITE_GITHUB_REPO` (default: `atmos`)
- `VITE_RELEASES_REPO` (default: `atmos-releases`)

## 3. SPA Route Fallback

All client-side routes (`/features`, `/gallery`, `/download`, `/changelog`, `/docs`, `/privacy`, `/open-source`) are rewritten to `/index.html` by `website/public/_redirects`:

```text
/* /index.html 200
```

## 4. Installer Distribution Rule

No `.exe` or `.msi` installers are stored inside `website/`. All Windows installers (`Atmos-Setup.exe`), `SHA256SUMS.txt`, and `latest.json` are served from **GitHub Releases** on `LuxShar007/atmos-releases`.
