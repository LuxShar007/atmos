import { createFirebaseAdminVerifier, extractBearerToken } from "../_lib/firebaseAdmin.js";
import {
  createPeachCheckout,
  PaddleApiError,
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
  readJsonBody,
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
  if (!checkRateLimit(req, res, { bucket: "peach-checkout", limit: 12, windowMs: 60_000 })) {
    return;
  }
  const env = getEnvFromProcess();
  if (
    !env.TURSO_DATABASE_URL ||
    !env.TURSO_AUTH_TOKEN ||
    !env.PADDLE_API_KEY ||
    !env.PADDLE_CLIENT_TOKEN
  ) {
    res.status(503).json({ error: "Atmos Peach checkout is not configured on the server yet." });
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
    const body = await readJsonBody<{ tier?: string }>(req);
    const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
    const paddle = new LivePaddleGateway(env.PADDLE_API_KEY, resolvePaddleEnvironment(env));
    const checkout = await createPeachCheckout(env, store, paddle, {
      email: auth.user.email,
      tier: body.tier ?? "",
      firebaseUid: auth.user.uid,
    });
    res.status(200).json(checkout);
  } catch (err) {
    if (err instanceof PaddleApiError) {
      const status = err.status >= 400 && err.status < 600 ? err.status : 400;
      res.status(status).json({
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.requestId ? { requestId: err.requestId } : {}),
      });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : "Failed to create Paddle checkout.",
    });
  }
}
