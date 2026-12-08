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

export async function readRawBody(req: VercelRequestLike): Promise<string> {
  if (typeof req.body === "string") return req.body;
  if (req[Symbol.asyncIterator]) {
    const chunks: Uint8Array[] = [];
    const enc = new TextEncoder();
    for await (const chunk of req as AsyncIterable<Uint8Array | string>) {
      chunks.push(typeof chunk === "string" ? enc.encode(chunk) : chunk);
    }
    const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder().decode(merged);
  }
  if (req.body && typeof req.body === "object") {
    return JSON.stringify(req.body);
  }
  return "";
}

/**
 * Reads only the original raw request body (string, Buffer/Uint8Array, or async stream).
 * Returns null if the body was already parsed into a plain JS object without a raw stream.
 */
export async function readStrictRawBody(req: VercelRequestLike): Promise<string | null> {
  if (typeof req.body === "string") return req.body;
  if (req.body instanceof Uint8Array) return new TextDecoder().decode(req.body);
  if (req[Symbol.asyncIterator]) {
    const chunks: Uint8Array[] = [];
    const enc = new TextEncoder();
    for await (const chunk of req as AsyncIterable<Uint8Array | string>) {
      chunks.push(typeof chunk === "string" ? enc.encode(chunk) : chunk);
    }
    const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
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
): Promise<T> {
  if (req.body && typeof req.body === "object") {
    return req.body as T;
  }
  const raw = await readRawBody(req);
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
