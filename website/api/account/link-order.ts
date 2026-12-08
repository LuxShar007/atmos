import { createFirebaseAdminVerifier, extractBearerToken } from "../_lib/firebaseAdmin.js";
import {
  confirmAccountOrderLink,
  requestAccountOrderLink,
  requireVerifiedFirebaseUser,
} from "../_lib/peachBackend.js";
import {
  createSendGridGatewayFromEnv,
  getEnvFromProcess,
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
  if (!checkRateLimit(req, res, { bucket: "account-link-order", limit: 5, windowMs: 300_000 })) {
    return;
  }
  const env = getEnvFromProcess();
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
    res.status(503).json({ error: "Account database is not configured." });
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
  const body = await readJsonBody<{ action?: string; orderId?: string; token?: string }>(req);
  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);

  if (body.action === "confirm") {
    const confirmed = await confirmAccountOrderLink(store, auth.user, body.token ?? "");
    if (!confirmed.ok) {
      res.status(confirmed.status).json({ error: confirmed.error });
      return;
    }
    res.status(200).json(confirmed);
    return;
  }

  const mailer = createSendGridGatewayFromEnv(env);
  if (!mailer) {
    res.status(503).json({ error: "Transactional email delivery is not configured." });
    return;
  }
  const requested = await requestAccountOrderLink(env, store, mailer, auth.user, body.orderId ?? "");
  if (!requested.ok) {
    res.status(requested.status).json({ error: requested.error });
    return;
  }
  res.status(200).json(requested);
}
