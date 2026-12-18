import {
  deactivateCustomerDevice,
  requestManageLink,
  resolveManageSession,
} from "../_lib/peachBackend.js";
import {
  createSendGridGatewayFromEnv,
  getEnvFromProcess,
  LiveKeygenAdminGateway,
  TursoPeachStore,
  type VercelPeachEnv,
} from "../_lib/vercelAdapters.js";
import {
  checkRateLimit,
  enforceAllowedOrigin,
  readJsonBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

function buildKeygen(env: VercelPeachEnv): LiveKeygenAdminGateway | null {
  if (!env.KEYGEN_ACCOUNT_ID || !env.KEYGEN_ADMIN_TOKEN) return null;
  return new LiveKeygenAdminGateway(env.KEYGEN_ACCOUNT_ID, env.KEYGEN_ADMIN_TOKEN, {
    PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE ?? "",
    PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES ?? "",
    PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES ?? "",
  });
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
): Promise<void> {
  const env = getEnvFromProcess();
  if (!enforceAllowedOrigin(req, res)) {
    return;
  }
  if (req.method === "OPTIONS") {
    res.status(204).json({});
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "peach-manage", limit: 12, windowMs: 60_000 })) {
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
    res.status(503).json({ error: "License management database is not configured." });
    return;
  }
  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);

  if (req.method === "POST") {
    const mailer = createSendGridGatewayFromEnv(env);
    if (!mailer) {
      res.status(503).json({ error: "Email delivery is not configured." });
      return;
    }
    let body: { email?: string };
    try {
      body = await readJsonBody<{ email?: string }>(req);
    } catch {
      res.status(400).json({ error: "Invalid request payload." });
      return;
    }
    res.status(200).json(await requestManageLink(env, store, mailer, body.email ?? ""));
    return;
  }

  const keygen = buildKeygen(env);
  if (!keygen) {
    res.status(503).json({ error: "License provider is not configured." });
    return;
  }

  if (req.method === "GET") {
    const parsedUrl = new URL(req.url ?? "/", "https://a5mos.studio");
    const token = parsedUrl.searchParams.get("token") ?? "";
    const session = await resolveManageSession(store, keygen, token);
    if (!session) {
      res.status(401).json({ error: "Invalid or expired management link." });
      return;
    }
    res.status(200).json(session);
    return;
  }

  if (req.method === "DELETE") {
    let body: { token?: string; machineId?: string };
    try {
      body = await readJsonBody<{ token?: string; machineId?: string }>(req);
    } catch {
      res.status(400).json({ error: "Invalid request payload." });
      return;
    }
    const machineId = typeof body.machineId === "string" ? body.machineId.trim() : "";
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(machineId)) {
      res.status(400).json({ error: "Invalid device identifier." });
      return;
    }
    const result = await deactivateCustomerDevice(
      store,
      keygen,
      body.token ?? "",
      machineId,
    );
    if (!result.ok) {
      res.status(401).json({ error: "Invalid or expired management link." });
      return;
    }
    res.status(200).json(result);
    return;
  }

  res.status(405).json({ error: "Method not allowed." });
}
