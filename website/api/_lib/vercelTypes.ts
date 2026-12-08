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
