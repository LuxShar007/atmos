import { getPublicPaddleEnvironment, handlePaddleWebhook } from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LiveKeygenAdminGateway,
  ResendEmailGateway,
  TursoPeachStore,
} from "../_lib/vercelAdapters.js";
import {
  getHeader,
  readRawBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const env = getEnvFromProcess();
  const paddleEnv = getPublicPaddleEnvironment(env);
  const hasEmailConfig = Boolean(env.EMAIL_API_KEY && env.EMAIL_FROM);
  if (
    !paddleEnv ||
    !env.TURSO_DATABASE_URL ||
    !env.TURSO_AUTH_TOKEN ||
    !env.PADDLE_WEBHOOK_SECRET ||
    !env.KEYGEN_ACCOUNT_ID ||
    !env.KEYGEN_ADMIN_TOKEN ||
    !env.KEYGEN_POLICY_PEACH_1_DEVICE ||
    !env.KEYGEN_POLICY_PEACH_3_DEVICES ||
    !env.KEYGEN_POLICY_PEACH_5_DEVICES ||
    (paddleEnv === "production" && !hasEmailConfig)
  ) {
    res.status(503).json({ error: "Paddle webhook processor not configured." });
    return;
  }

  const rawBody = await readRawBody(req);
  const signatureHeader = getHeader(req.headers, "paddle-signature");

  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const keygen = new LiveKeygenAdminGateway(env.KEYGEN_ACCOUNT_ID, env.KEYGEN_ADMIN_TOKEN, {
    PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE,
    PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES,
    PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES,
  });
  const mailer =
    hasEmailConfig && env.EMAIL_API_KEY && env.EMAIL_FROM
      ? new ResendEmailGateway(env.EMAIL_API_KEY, env.EMAIL_FROM)
      : null;

  const result = await handlePaddleWebhook(env, store, keygen, mailer, {
    rawBody,
    signatureHeader,
  });
  res.status(result.status).json({ outcome: result.outcome });
}
