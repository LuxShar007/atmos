import {
  deactivateCustomerDevice,
  requestManageLink,
  resolveManageSession,
} from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LiveKeygenAdminGateway,
  SendGridEmailGateway,
  TursoPeachStore,
  type VercelPeachEnv,
} from "../_lib/vercelAdapters.js";
import {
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
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
    res.status(503).json({ error: "License management database is not configured." });
    return;
  }
  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);

  if (req.method === "POST") {
    if (!env.SENDGRID_API_KEY?.trim() || !env.SENDGRID_FROM_EMAIL?.trim()) {
      res.status(503).json({ error: "Email delivery is not configured." });
      return;
    }
    const body = await readJsonBody<{ email?: string }>(req);
    const mailer = new SendGridEmailGateway(
      env.SENDGRID_API_KEY,
      env.SENDGRID_FROM_EMAIL,
      env.SENDGRID_FROM_NAME || "Atmos",
    );
    res.status(200).json(await requestManageLink(env, store, mailer, body.email ?? ""));
    return;
  }

  const keygen = buildKeygen(env);
  if (!keygen) {
    res.status(503).json({ error: "License provider is not configured." });
    return;
  }

  if (req.method === "GET") {
    const parsedUrl = new URL(req.url ?? "/", "https://a5mos.vercel.app");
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
    const body = await readJsonBody<{ token?: string; machineId?: string }>(req);
    const result = await deactivateCustomerDevice(
      store,
      keygen,
      body.token ?? "",
      body.machineId ?? "",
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
