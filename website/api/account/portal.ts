import { createFirebaseAdminVerifier, extractBearerToken } from "../_lib/firebaseAdmin.js";
import {
  createAccountPortalSession,
  requireVerifiedFirebaseUser,
  resolvePaddleEnvironment,
} from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LivePaddleGateway,
  TursoPeachStore,
} from "../_lib/vercelAdapters.js";
import {
  checkRateLimit,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "account-portal", limit: 10, windowMs: 60_000 })) {
    return;
  }
  const env = getEnvFromProcess();
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN || !env.PADDLE_API_KEY) {
    res.status(503).json({ error: "Customer portal is not configured." });
    return;
  }
  const auth = await requireVerifiedFirebaseUser(
    createFirebaseAdminVerifier(env),
    extractBearerToken(req),
    { requireEmailVerified: true },
  );
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  try {
    const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
    const paddle = new LivePaddleGateway(env.PADDLE_API_KEY, resolvePaddleEnvironment(env));
    res.status(200).json(await createAccountPortalSession(store, paddle, auth.user));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Unable to open billing portal.",
    });
  }
}
