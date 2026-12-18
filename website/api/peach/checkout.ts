import {
  createPeachCheckout,
  isPeachSalesEnabled,
  normalizeCountryCode,
  PaddleApiError,
  resolvePaddleEnvironment,
} from "../_lib/peachBackend.js";
import {
  getEnvFromProcess,
  LivePaddleGateway,
  TursoPeachStore,
} from "../_lib/vercelAdapters.js";
import {
  checkRateLimit,
  enforceAllowedOrigin,
  getHeader,
  readJsonBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
): Promise<void> {
  if (!enforceAllowedOrigin(req, res)) {
    return;
  }
  if (req.method === "OPTIONS") {
    res.status(204).json({});
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "peach-checkout", limit: 12, windowMs: 60_000 })) {
    return;
  }
  const env = getEnvFromProcess();
  if (!isPeachSalesEnabled(env)) {
    res.status(503).json({
      error: "Purchases temporarily paused while we complete launch preparation.",
    });
    return;
  }
  if (
    !env.TURSO_DATABASE_URL ||
    !env.TURSO_AUTH_TOKEN ||
    !env.PADDLE_API_KEY ||
    !env.PADDLE_CLIENT_TOKEN
  ) {
    res.status(503).json({ error: "Atmos Peach checkout is not configured on the server yet." });
    return;
  }
  try {
    const body = await readJsonBody<{ email?: string; tier?: string; countryCode?: string }>(req);
    const resolvedCountry =
      normalizeCountryCode(body.countryCode) ??
      normalizeCountryCode(getHeader(req.headers, "x-vercel-ip-country")) ??
      "US";
    const store = new TursoPeachStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
    const paddle = new LivePaddleGateway(env.PADDLE_API_KEY, resolvePaddleEnvironment(env));
    const checkout = await createPeachCheckout(env, store, paddle, {
      email: body.email ?? "",
      tier: body.tier ?? "",
      countryCode: resolvedCountry,
    });
    res.status(200).json({
      transactionId: checkout.transactionId,
      tier: checkout.tier,
      maxDevices: checkout.maxDevices,
      countryCode: checkout.countryCode,
      currencyCode: checkout.currencyCode,
      formattedTotal: checkout.formattedTotal,
    });
  } catch (err) {
    if (err instanceof PaddleApiError) {
      console.error(`[checkout] paddle_error status=${err.status} code=${err.code ?? "none"}`);
      res.status(502).json({
        error: "Unable to start checkout right now. Please try again.",
      });
      return;
    }
    const msg = err instanceof Error ? err.message : "";
    const isClientValidation =
      msg.includes("valid email address") ||
      msg.includes("Invalid Atmos Peach tier") ||
      msg.includes("Request body too large");
    if (isClientValidation) {
      res.status(400).json({ error: msg });
      return;
    }
    const isPaused = msg.includes("Purchases temporarily paused");
    if (isPaused) {
      res.status(503).json({ error: msg });
      return;
    }
    const isUnavailable =
      msg.includes("not yet set") || msg.includes("Email delivery is not configured");
    if (isUnavailable) {
      res.status(503).json({ error: "Atmos Peach checkout is temporarily unavailable." });
      return;
    }
    console.error("[checkout] unexpected_error");
    res.status(400).json({
      error: "Failed to initiate checkout. Please check your details and try again.",
    });
  }
}
