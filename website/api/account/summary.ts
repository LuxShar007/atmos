import { createFirebaseAdminVerifier, extractBearerToken } from "../_lib/firebaseAdmin.js";
import { getAccountSummary, requireVerifiedFirebaseUser } from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LiveKeygenAdminGateway,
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
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "account-summary", limit: 30, windowMs: 60_000 })) {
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
    { requireEmailVerified: false },
  );
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const keygen =
    env.KEYGEN_ACCOUNT_ID && env.KEYGEN_ADMIN_TOKEN
      ? new LiveKeygenAdminGateway(env.KEYGEN_ACCOUNT_ID, env.KEYGEN_ADMIN_TOKEN, {
          PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE ?? "",
          PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES ?? "",
          PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES ?? "",
        })
      : null;

  res.status(200).json(await getAccountSummary(store, keygen, auth.user));
}
