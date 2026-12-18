import {
  createAuthenticatedPortalSession,
  resolvePaddleEnvironment,
} from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LivePaddleGateway,
  TursoPeachStore,
} from "../_lib/vercelAdapters.js";
import {
  checkRateLimit,
  enforceAllowedOrigin,
  readJsonBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
): Promise<void> {
  if (!enforceAllowedOrigin(req, res)) {
    return;
  }
  if (req.method === "OPTIONS") {
    res.status(204).json({});
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "peach-portal", limit: 10, windowMs: 60_000 })) {
    return;
  }

  const env = getEnvFromProcess();
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN || !env.PADDLE_API_KEY) {
    res.status(503).json({ error: "Customer portal is not configured." });
    return;
  }

  try {
    const body = await readJsonBody<{ token?: string }>(req);
    const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
    const paddle = new LivePaddleGateway(env.PADDLE_API_KEY, resolvePaddleEnvironment(env));
    const session = await createAuthenticatedPortalSession(store, paddle, body.token ?? "");
    res.status(200).json(session);
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : "Unable to create customer portal session.",
    });
  }
}
