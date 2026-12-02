# Atmos — Website Deployment (Vercel)

The Atmos website lives in `website/` (React 19, TypeScript, Vite, Tailwind CSS v4) and is hosted on **Vercel** (`https://a5mos.vercel.app/`), with Vercel Serverless Functions in `website/api/` for Atmos Peach Paddle Billing checkout, webhooks, and customer device management.

## 1. Vercel Project Settings

| Setting | Value |
| --- | --- |
| **Source Repository** | `LuxShar007/atmos` |
| **Root Directory** | `website` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Node.js Version** | `22.x` |

`website/vercel.json` configures SPA rewrites (`/((?!api/).*) -> /index.html`), `/api/*` routing to `website/api/`, and strict Content Security Policy + HTTP security headers.

## 2. Database & Required Vercel Environment Variables

1. Create a **Turso** (libSQL/SQLite) database, apply `website/api/schema.sql`, and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel Environment Variables.
2. Add the Paddle Sandbox, Keygen, and Resend variables documented in `docs/PADDLE_SETUP.md`.
3. Point your Paddle Sandbox notification destination to `https://a5mos.vercel.app/api/paddle/webhook`.
