import { revalidateDeviceSession } from "../_lib/peachSecurity.js";
import {
  getEnvFromProcess,
  LiveKeygenAdminGateway,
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
  if (!enforceAllowedOrigin(req, res)) return;
  if (req.method === "OPTIONS") {
    res.status(204).json({});
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "peach-revalidate", limit: 20, windowMs: 60_000 })) {
    return;
  }

  const env = getEnvFromProcess();
  if (
    !env.TURSO_DATABASE_URL ||
    !env.TURSO_AUTH_TOKEN ||
    !env.KEYGEN_ACCOUNT_ID ||
    !env.KEYGEN_ADMIN_TOKEN ||
    !env.ATMOS_LICENSE_SIGNING_PRIVATE_KEY
  ) {
    res.status(503).json({ error: "License revalidation service is not configured." });
    return;
  }

  let body: { deviceToken?: string; deviceFingerprint?: string };
  try {
    body = await readJsonBody(req);
  } catch {
    res.status(400).json({ error: "Invalid request payload." });
    return;
  }

  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const keygen = new LiveKeygenAdminGateway(env.KEYGEN_ACCOUNT_ID, env.KEYGEN_ADMIN_TOKEN, {
    PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE ?? "",
    PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES ?? "",
    PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES ?? "",
  });

  res.setHeader("Cache-Control", "no-store");
  const result = await revalidateDeviceSession(env, store, keygen, {
    deviceToken: body.deviceToken ?? "",
    deviceFingerprint: body.deviceFingerprint ?? "",
  });

  if (!result.ok) {
    res.status(result.status).json(result);
    return;
  }
  res.status(200).json(result);
}
