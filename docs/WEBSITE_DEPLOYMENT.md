# Atmos — Website Deployment (Cloudflare Pages + Functions)

The Atmos website lives in `website/` (React 19, TypeScript, Vite, Tailwind CSS v4) with Cloudflare Pages Functions in `website/functions/` for Atmos Peach Paddle Billing checkout, webhooks, and customer device management.

> **Important:** The legacy `https://a5mos.vercel.app/` Vercel deployment only serves static frontend files and returns `404` for `/api/paddle/webhook` and `/api/peach/*`. Deploy `website/` on **Cloudflare Pages** so `website/functions/` is active.

## 1. Cloudflare Pages Build Settings

In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:

| Setting | Value |
| --- | --- |
| **Source Repository** | `LuxShar007/atmos` |
| **Production branch** | `main` *(or `feat/atmos-peach-edition` for Sandbox preview)* |
| **Framework preset** | `Vite` |
| **Root directory** | `website` |
| **Build command** | `npm run build` *(or `npm ci && npm run build`)* |
| **Build output directory** | `dist` |
| **Node.js version** | `22` (`NODE_VERSION=22`) |

## 2. D1 Database & Required Secrets

1. Create a Cloudflare D1 database (e.g. `atmos-peach`), initialize it with `website/functions/schema.sql`, and bind it as `PEACH_DB` in Cloudflare Pages → Settings → Functions → D1 database bindings.
2. Add the Paddle Sandbox, Keygen, and Resend secrets documented in `docs/PADDLE_SETUP.md`.
3. Point your Paddle Sandbox notification destination to `https://<your-pages-domain>/api/paddle/webhook`.

## 3. SPA Routing & Release Integrity
- `website/public/_redirects` (`/* /index.html 200`) handles direct navigation and refresh on `/features`, `/peach`, `/manage`, `/gallery`, `/download`, `/changelog`, `/docs`, `/privacy`, `/terms`, `/refunds`, and `/open-source`.
- Only published non-draft, non-prerelease releases from `LuxShar007/atmos-releases` appear in the primary Download and Stable Changelog views.
