import {
  deactivateRecoveryDevice,
  inspectRecoveryTarget,
  replaceCompromisedLicense,
  requestRecoveryOtp,
  rotateRecoveryCode,
} from "../_lib/peachSecurity.js";
import {
  createSendGridGatewayFromEnv,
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
  if (!checkRateLimit(req, res, { bucket: "peach-recovery", limit: 10, windowMs: 60_000 })) {
    return;
  }

  const env = getEnvFromProcess();
  if (
    !env.TURSO_DATABASE_URL ||
    !env.TURSO_AUTH_TOKEN ||
    !env.KEYGEN_ACCOUNT_ID ||
    !env.KEYGEN_ADMIN_TOKEN ||
    !env.ATMOS_OTP_PEPPER?.trim()
  ) {
    res.status(503).json({ error: "Recovery service is not configured." });
    return;
  }

  let body: {
    action?: string;
    purpose?: "recover_key" | "rotate_recovery";
    email?: string;
    challengeId?: string;
    otp?: string;
    recoveryCode?: string;
    machineId?: string;
  };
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
  const mailer = createSendGridGatewayFromEnv(env);
  res.setHeader("Cache-Control", "no-store");

  try {
    if (body.action === "request_otp") {
      if (!mailer) {
        res.status(503).json({ error: "Email delivery is not configured." });
        return;
      }
      const purpose = body.purpose === "rotate_recovery" ? "rotate_recovery" : "recover_key";
      const out = await requestRecoveryOtp(env, store, mailer, {
        email: body.email ?? "",
        purpose,
      });
      res.status(200).json(out);
      return;
    }

    if (body.action === "inspect") {
      const out = await inspectRecoveryTarget(env, store, keygen, {
        email: body.email,
        challengeId: body.challengeId,
        otp: body.otp,
        recoveryCode: body.recoveryCode,
      });
      res.status(out.ok ? 200 : out.status).json(out);
      return;
    }

    if (body.action === "replace_key") {
      const out = await replaceCompromisedLicense(env, store, keygen, mailer, {
        email: body.email,
        challengeId: body.challengeId,
        otp: body.otp,
        recoveryCode: body.recoveryCode,
      });
      res.status(out.ok ? 200 : out.status).json(out);
      return;
    }

    if (body.action === "rotate_recovery_code") {
      const out = await rotateRecoveryCode(env, store, mailer, {
        challengeId: body.challengeId ?? "",
        otp: body.otp ?? "",
      });
      res.status(out.ok ? 200 : out.status).json(out);
      return;
    }

    if (body.action === "deactivate_device") {
      const machineId = typeof body.machineId === "string" ? body.machineId.trim() : "";
      if (!/^[a-zA-Z0-9_-]{4,128}$/.test(machineId)) {
        res.status(400).json({ error: "Invalid device identifier." });
        return;
      }
      const out = await deactivateRecoveryDevice(env, store, keygen, mailer, {
        machineId,
        email: body.email,
        challengeId: body.challengeId,
        otp: body.otp,
        recoveryCode: body.recoveryCode,
      });
      res.status(out.ok ? 200 : out.status).json(out);
      return;
    }

    res.status(400).json({ error: "Unsupported recovery action." });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Recovery request failed.";
    res.status(429).json({ error: msg });
  }
}
