import {
  D1PeachStore,
  LivePaddleGateway,
  type CloudflarePeachEnv,
} from "../../lib/cloudflareAdapters";
import { createPeachCheckout, resolvePaddleEnvironment } from "../../lib/peachBackend";

export async function onRequestPost(context: {
  request: Request;
  env: CloudflarePeachEnv;
}): Promise<Response> {
  if (
    !context.env.PEACH_DB ||
    !context.env.PADDLE_API_KEY ||
    !context.env.PADDLE_CLIENT_TOKEN
  ) {
    return Response.json(
      { error: "Atmos Peach checkout is not configured on the server yet." },
      { status: 503 },
    );
  }
  try {
    const body = (await context.request.json()) as { email?: string; tier?: string };
    const store = new D1PeachStore(context.env.PEACH_DB);
    const paddle = new LivePaddleGateway(
      context.env.PADDLE_API_KEY,
      resolvePaddleEnvironment(context.env),
    );
    const checkout = await createPeachCheckout(context.env, store, paddle, {
      email: body.email ?? "",
      tier: body.tier ?? "",
    });
    return Response.json(checkout);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to create Paddle checkout." },
      { status: 400 },
    );
  }
}
