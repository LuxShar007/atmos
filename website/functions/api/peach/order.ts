import {
  D1PeachStore,
  LiveRazorpayGateway,
  type CloudflarePeachEnv,
} from "../../lib/cloudflareAdapters";
import { createPeachOrder } from "../../lib/peachBackend";

export async function onRequestPost(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (!context.env.PEACH_DB || !context.env.RAZORPAY_KEY_ID || !context.env.RAZORPAY_KEY_SECRET) {
    return Response.json(
      { error: "Atmos Peach checkout is not configured on the server yet." },
      { status: 503 },
    );
  }
  try {
    const body = (await context.request.json()) as { email?: string; tier?: string };
    const store = new D1PeachStore(context.env.PEACH_DB);
    const rzp = new LiveRazorpayGateway(
      context.env.RAZORPAY_KEY_ID,
      context.env.RAZORPAY_KEY_SECRET,
    );
    const order = await createPeachOrder(context.env, store, rzp, {
      email: body.email ?? "",
      tier: body.tier ?? "",
    });
    return Response.json(order);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to create order." },
      { status: 400 },
    );
  }
}
