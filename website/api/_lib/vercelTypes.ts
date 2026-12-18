export interface VercelRequestLike {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  [Symbol.asyncIterator]?: () => AsyncIterator<Uint8Array | string>;
}

export interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

export function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const val = headers[name.toLowerCase()] ?? headers[name];
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

export const DEFAULT_MAX_JSON_BYTES = 65_536;
export const DEFAULT_MAX_WEBHOOK_BYTES = 1_048_576;

export async function readRawBody(
  req: VercelRequestLike,
  maxBytes = DEFAULT_MAX_JSON_BYTES,
): Promise<string> {
  if (typeof req.body === "string") {
    if (new TextEncoder().encode(req.body).byteLength > maxBytes) {
      throw new Error("Request body too large.");
    }
    return req.body;
  }
  if (req[Symbol.asyncIterator]) {
    const chunks: Uint8Array[] = [];
    const enc = new TextEncoder();
    let total = 0;
    for await (const chunk of req as AsyncIterable<Uint8Array | string>) {
      const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk;
      total += bytes.byteLength;
      if (total > maxBytes) {
        throw new Error("Request body too large.");
      }
      chunks.push(bytes);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder().decode(merged);
  }
  if (req.body && typeof req.body === "object") {
    const serialized = JSON.stringify(req.body);
    if (new TextEncoder().encode(serialized).byteLength > maxBytes) {
      throw new Error("Request body too large.");
    }
    return serialized;
  }
  return "";
}

/**
 * Reads only the original raw request body (string, Buffer/Uint8Array, or async stream).
 * Returns null if the body was already parsed into a plain JS object without a raw stream.
 */
export async function readStrictRawBody(
  req: VercelRequestLike,
  maxBytes = DEFAULT_MAX_WEBHOOK_BYTES,
): Promise<string | null> {
  if (typeof req.body === "string") {
    if (new TextEncoder().encode(req.body).byteLength > maxBytes) {
      throw new Error("Request body too large.");
    }
    return req.body;
  }
  if (req.body instanceof Uint8Array) {
    if (req.body.byteLength > maxBytes) {
      throw new Error("Request body too large.");
    }
    return new TextDecoder().decode(req.body);
  }
  if (req[Symbol.asyncIterator]) {
    const chunks: Uint8Array[] = [];
    const enc = new TextEncoder();
    let total = 0;
    for await (const chunk of req as AsyncIterable<Uint8Array | string>) {
      const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk;
      total += bytes.byteLength;
      if (total > maxBytes) {
        throw new Error("Request body too large.");
      }
      chunks.push(bytes);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder().decode(merged);
  }
  return null;
}

export async function readJsonBody<T = Record<string, unknown>>(
  req: VercelRequestLike,
  maxBytes = DEFAULT_MAX_JSON_BYTES,
): Promise<T> {
  if (req.body && typeof req.body === "object") {
    const serialized = JSON.stringify(req.body);
    if (new TextEncoder().encode(serialized).byteLength > maxBytes) {
      throw new Error("Request body too large.");
    }
    return req.body as T;
  }
  const raw = await readRawBody(req, maxBytes);
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function getClientIp(headers: Record<string, string | string[] | undefined>): string {
  const xff = getHeader(headers, "x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return getHeader(headers, "x-real-ip").trim() || "unknown";
}

export function checkRateLimit(
  req: VercelRequestLike,
  res: VercelResponseLike,
  opts: { bucket: string; limit: number; windowMs: number; nowMs?: number },
): boolean {
  const now = opts.nowMs ?? Date.now();
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const key = `${opts.bucket}:${getClientIp(req.headers)}`;
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return true;
  }
  if (existing.count >= opts.limit) {
    const retrySecs = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retrySecs));
    res.status(429).json({ error: "Too many requests. Please try again shortly." });
    return false;
  }
  existing.count += 1;
  return true;
}

const ALLOWED_ORIGINS = new Set([
  "https://a5mos.studio",
  "https://www.a5mos.studio",
  "https://atmos-website-mu.vercel.app",
  "https://atmos-website-atmos-062a.vercel.app",
  "https://a5mosstdio.vercel.app",
  "https://a5mos.vercel.app",
  "http://localhost:5173",
  "http://localhost:4173",
]);

const SCOPED_PREVIEW_HOST_RE = /^atmos-website-[a-z0-9-]+-atmos-062a\.vercel\.app$/;

function getScopedPreviewOrigin(): string | null {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if (!env || env.VERCEL_ENV?.trim().toLowerCase() !== "preview") {
    return null;
  }
  const host = env.VERCEL_URL?.trim().toLowerCase();
  if (!host || !SCOPED_PREVIEW_HOST_RE.test(host)) {
    return null;
  }
  return `https://${host}`;
}

export function isOriginAllowed(origin: string): boolean {
  if (ALLOWED_ORIGINS.has(origin)) {
    return true;
  }
  const scopedPreviewOrigin = getScopedPreviewOrigin();
  return scopedPreviewOrigin !== null && origin === scopedPreviewOrigin;
}

/**
 * Enforces strict CORS & same-origin checks for browser state-changing API calls.
 */
export function enforceAllowedOrigin(
  req: VercelRequestLike,
  res: VercelResponseLike,
): boolean {
  const origin = getHeader(req.headers, "origin").trim();
  if (!origin) {
    const fetchSite = getHeader(req.headers, "sec-fetch-site").trim().toLowerCase();
    if (fetchSite === "cross-site") {
      res.status(403).json({ error: "Origin not allowed." });
      return false;
    }
    const referer = getHeader(req.headers, "referer").trim();
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (!isOriginAllowed(refOrigin)) {
          res.status(403).json({ error: "Origin not allowed." });
          return false;
        }
      } catch {
        res.status(403).json({ error: "Origin not allowed." });
        return false;
      }
    }
    return true;
  }
  if (!isOriginAllowed(origin)) {
    res.status(403).json({ error: "Origin not allowed." });
    return false;
  }
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  return true;
}

export function isValidEmail(email: string): boolean {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (/[\u0000-\u001F\u007F\s<>]/.test(trimmed)) return false;
  return /^[^\s@<>()[\]\\,;:\"]+@[^\s@<>()[\]\\,;:\"]+\.[^\s@<>()[\]\\,;:\"]{2,}$/.test(trimmed);
}

/**
 * Strips ASCII control characters and angle brackets to mitigate XSS/injection in text inputs.
 */
export function sanitizePlainText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength);
}
