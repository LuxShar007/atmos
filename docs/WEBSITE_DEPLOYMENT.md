# Atmos — Website Deployment (Cloudflare Pages)

The Atmos product website lives in the standalone `website/` directory (React, TypeScript, Vite, Tailwind CSS) and is configured for Git-based automatic deployment on **Cloudflare Pages**.

## 1. Cloudflare Pages Build Settings

When connecting your GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:

| Setting | Value |
| --- | --- |
| **Framework preset** | `Vite` (or `None`) |
| **Production branch** | `main` |
| **Root directory** | `website` |
| **Build command** | `npm ci && npm run build` |
| **Build output directory** | `dist` |
| **Node.js version** | `20` or `22` (set `NODE_VERSION=22` env var if needed) |

## 2. Environment Variables (GitHub Repository Link)

Set these in **Cloudflare Pages → Settings → Environment variables** (Production and Preview) so every download, release, and source link points to your actual GitHub repository:

- `VITE_GITHUB_OWNER`: Your GitHub username or organization
- `VITE_GITHUB_REPO`: Your GitHub repository name (e.g., `atmos`)

## 3. Assigning a Free `*.pages.dev` Subdomain

1. During initial project creation in Cloudflare Pages, choose a **Project name** (for example `atmos-desktop` or `get-atmos`).
2. Cloudflare automatically assigns `<project-name>.pages.dev` with free HTTPS/TLS and global CDN caching.
3. SPA routing (`/` , `/features`, `/gallery`, `/download`, `/changelog`, `/docs`, `/privacy`, `/open-source`) is handled automatically by `website/public/_redirects` (`/* /index.html 200`).

## 4. Installer Hosting Rule

Do **not** place `.exe` or `.msi` installers inside `website/public/`. All Windows installers, `SHA256SUMS.txt`, and `latest.json` are hosted on **GitHub Releases** and linked directly from `website/src/config/release.ts`.

## 5. Deploying Website Changes

Push commits to your production branch (e.g., `main`). Cloudflare Pages detects changes under `website/` and automatically builds and publishes a new deployment.
