import { handleSendGridEventWebhook } from "../_lib/peachBackend.js";
import { getEnvFromProcess, TursoPeachStore } from "../_lib/vercelAdapters.js";
import {
  getHeader,
  readStrictRawBody,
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
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN || !env.SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY) {
    res.status(503).json({ error: "SendGrid event webhook is not configured." });
    return;
  }

  const rawBody = await readStrictRawBody(req);
  if (!rawBody) {
    res.status(400).json({ error: "Original raw request body is required." });
    return;
  }
  const signatureHeader = getHeader(req.headers, "x-twilio-email-event-webhook-signature");
  const timestampHeader = getHeader(req.headers, "x-twilio-email-event-webhook-timestamp");

  const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const result = await handleSendGridEventWebhook(env, store, {
    rawBody,
    signatureHeader,
    timestampHeader,
  });
  res.status(result.status).json({ processed: result.processed });
}

