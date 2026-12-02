import { D1PeachStore, type CloudflarePeachEnv } from "../../lib/cloudflareAdapters";
import { verifyCheckoutPayment } from "../../lib/peachBackend";

export async function onRequestPost(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (!context.env.PEACH_DB || !context.env.RAZORPAY_KEY_SECRET) {
    return Response.json({ error: "Checkout verification unavailable." }, { status: 503 });
  }
  try {
    const body = (await context.request.json()) as {
      orderId?: string;
      paymentId?: string;
      signature?: string;
    };
    const store = new D1PeachStore(context.env.PEACH_DB);
    const res = await verifyCheckoutPayment(context.env, store, {
      orderId: body.orderId ?? "",
      paymentId: body.paymentId ?? "",
      signature: body.signature ?? "",
    });
    return Response.json(res, { status: res.verified ? 200 : 400 });
  } catch {
    return Response.json({ verified: false, status: "invalid_request" }, { status: 400 });
  }
}
