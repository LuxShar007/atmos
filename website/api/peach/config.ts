import { getPublicPeachConfig } from "../_lib/peachBackend.js";
import { getEnvFromProcess } from "../_lib/vercelAdapters.js";
import {
  checkRateLimit,
  enforceAllowedOrigin,
  getHeader,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

function resolveVercelCountryCode(headers: Record<string, string | string[] | undefined>): string | null {
  const raw = getHeader(headers, "x-vercel-ip-country").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(raw) || raw === "XX" || raw === "T1") {
    return null;
  }
  return raw;
}

export default function handler(req: VercelRequestLike, res: VercelResponseLike): void {
  if (!enforceAllowedOrigin(req, res)) {
    return;
  }
  if (req.method === "OPTIONS") {
    res.status(204).json({});
    return;
  }
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "peach-config", limit: 30, windowMs: 60_000 })) {
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    ...getPublicPeachConfig(getEnvFromProcess()),
    countryCode: resolveVercelCountryCode(req.headers),
  });
}
