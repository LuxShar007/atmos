import { createFirebaseAdminVerifier, extractBearerToken } from "../_lib/firebaseAdmin.js";
import { recoverAccountLicense, requireVerifiedFirebaseUser } from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LiveKeygenAdminGateway,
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
  if (!checkRateLimit(req, res, { bucket: "account-recover-license", limit: 5, windowMs: 300_000 })) {
    return;
  }
  const env = getEnvFromProcess();
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN || !env.KEYGEN_ACCOUNT_ID || !env.KEYGEN_ADMIN_TOKEN) {
    res.status(503).json({ error: "License recovery is not configured." });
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
  const body = await readJsonBody<{ orderId?: string }>(req);
  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const keygen = new LiveKeygenAdminGateway(env.KEYGEN_ACCOUNT_ID, env.KEYGEN_ADMIN_TOKEN, {
    PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE ?? "",
    PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES ?? "",
    PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES ?? "",
  });
  const result = await recoverAccountLicense(store, keygen, auth.user, body.orderId ?? "");
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json(result);
}
