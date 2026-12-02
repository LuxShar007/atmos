import {
  D1PeachStore,
  LiveKeygenAdminGateway,
  ResendEmailGateway,
  type CloudflarePeachEnv,
} from "../../lib/cloudflareAdapters";
import { handleRazorpayWebhook } from "../../lib/peachBackend";

export async function onRequestPost(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (
    !context.env.PEACH_DB ||
    !context.env.RAZORPAY_WEBHOOK_SECRET ||
    !context.env.KEYGEN_ACCOUNT_ID ||
    !context.env.KEYGEN_ADMIN_TOKEN ||
    !context.env.KEYGEN_POLICY_PEACH_1_DEVICE ||
    !context.env.KEYGEN_POLICY_PEACH_3_DEVICES ||
    !context.env.KEYGEN_POLICY_PEACH_5_DEVICES ||
    !context.env.EMAIL_API_KEY ||
    !context.env.EMAIL_FROM
  ) {
    return Response.json({ error: "Webhook processor not configured." }, { status: 503 });
  }

  const rawBody = await context.request.text();
  const signature = context.request.headers.get("x-razorpay-signature") ?? "";
  const eventId = context.request.headers.get("x-razorpay-event-id") ?? "";

  const store = new D1PeachStore(context.env.PEACH_DB);
  const keygen = new LiveKeygenAdminGateway(
    context.env.KEYGEN_ACCOUNT_ID,
    context.env.KEYGEN_ADMIN_TOKEN,
    {
      PEACH_1_DEVICE: context.env.KEYGEN_POLICY_PEACH_1_DEVICE,
      PEACH_3_DEVICES: context.env.KEYGEN_POLICY_PEACH_3_DEVICES,
      PEACH_5_DEVICES: context.env.KEYGEN_POLICY_PEACH_5_DEVICES,
    },
  );
  const mailer = new ResendEmailGateway(context.env.EMAIL_API_KEY, context.env.EMAIL_FROM);

  const result = await handleRazorpayWebhook(context.env, store, keygen, mailer, {
    rawBody,
    signature,
    eventId,
  });
  return Response.json({ outcome: result.outcome }, { status: result.status });
}
