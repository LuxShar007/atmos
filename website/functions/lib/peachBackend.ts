export type PeachTierId = "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";

export const PEACH_TIERS: Record<
  PeachTierId,
  { id: PeachTierId; label: string; maxDevices: 1 | 3 | 5; subtitle: string }
> = {
  PEACH_1_DEVICE: {
    id: "PEACH_1_DEVICE",
    label: "Atmos Peach — 1 Device",
    maxDevices: 1,
    subtitle: "One active Windows PC",
  },
  PEACH_3_DEVICES: {
    id: "PEACH_3_DEVICES",
    label: "Atmos Peach — 3 Devices",
    maxDevices: 3,
    subtitle: "Up to three active Windows PCs",
  },
  PEACH_5_DEVICES: {
    id: "PEACH_5_DEVICES",
    label: "Atmos Peach — 5 Devices",
    maxDevices: 5,
    subtitle: "Up to five active Windows PCs",
  },
};

export function isValidPeachTier(raw: string): raw is PeachTierId {
  return raw === "PEACH_1_DEVICE" || raw === "PEACH_3_DEVICES" || raw === "PEACH_5_DEVICES";
}

export interface PeachOrderRecord {
  orderId: string;
  amountPaise: number;
  currency: string;
  product: "atmos-peach";
  tier: PeachTierId;
  maxDevices: number;
  email: string;
  status: "created" | "signature_verified" | "paid" | "failed";
  paymentId: string | null;
  keygenLicenseId: string | null;
  deliveryStatus: "pending" | "sent" | "failed";
}

export interface CustomerDevice {
  id: string;
  name: string;
  fingerprintShort: string;
  platform: string;
  activatedAt: string;
}

export interface CustomerLicenseSummary {
  licenseId: string;
  tier: PeachTierId | null;
  licenseKeyMasked: string;
  maxDevices: number;
  devices: CustomerDevice[];
}

export interface PeachStore {
  createOrder(order: PeachOrderRecord): Promise<void>;
  getOrder(orderId: string): Promise<PeachOrderRecord | null>;
  updateOrder(orderId: string, patch: Partial<PeachOrderRecord>): Promise<void>;
  hasWebhookEvent(eventId: string): Promise<boolean>;
  recordWebhookEvent(eventId: string, eventType: string): Promise<void>;
  saveManageToken(tokenHash: string, email: string, expiresAt: number): Promise<void>;
  getManageToken(tokenHash: string): Promise<{ email: string; expiresAt: number } | null>;
  getPaidOrderByEmail(email: string): Promise<PeachOrderRecord | null>;
}

export interface RazorpayGateway {
  createOrder(input: {
    amountPaise: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string; amount: number; currency: string }>;
}

export interface KeygenAdminGateway {
  createPerpetualPeachLicense(input: {
    email: string;
    tier: PeachTierId;
    maxDevices: number;
    orderId: string;
    paymentId: string;
  }): Promise<{ licenseId: string; licenseKey: string }>;
  listLicenseDevices(licenseId: string): Promise<CustomerLicenseSummary>;
  deactivateDevice(licenseId: string, machineId: string): Promise<void>;
}

export interface EmailGateway {
  sendPeachLicenseEmail(input: {
    to: string;
    tier: PeachTierId;
    maxDevices: number;
    licenseKey: string;
    orderId: string;
  }): Promise<void>;
  sendManageLinkEmail(input: {
    to: string;
    manageUrl: string;
  }): Promise<void>;
}

export interface PeachEnv {
  PEACH_1_DEVICE_PRICE_PAISE?: string;
  PEACH_3_DEVICES_PRICE_PAISE?: string;
  PEACH_5_DEVICES_PRICE_PAISE?: string;
  PEACH_CURRENCY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  KEYGEN_ACCOUNT_ID?: string;
  KEYGEN_ADMIN_TOKEN?: string;
  KEYGEN_POLICY_PEACH_1_DEVICE?: string;
  KEYGEN_POLICY_PEACH_3_DEVICES?: string;
  KEYGEN_POLICY_PEACH_5_DEVICES?: string;
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string;
  PUBLIC_SITE_URL?: string;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function sha256Hex(message: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(message));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyRazorpayPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): Promise<boolean> {
  if (!input.orderId || !input.paymentId || !input.signature || !input.secret) {
    return false;
  }
  const expected = await hmacSha256Hex(input.secret, `${input.orderId}|${input.paymentId}`);
  return timingSafeEqualHex(expected, input.signature.trim().toLowerCase());
}

export async function verifyRazorpayWebhookSignature(input: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): Promise<boolean> {
  if (!input.rawBody || !input.signature || !input.webhookSecret) {
    return false;
  }
  const expected = await hmacSha256Hex(input.webhookSecret, input.rawBody);
  return timingSafeEqualHex(expected, input.signature.trim().toLowerCase());
}

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function getTierPricePaise(env: PeachEnv, tier: PeachTierId): number | null {
  switch (tier) {
    case "PEACH_1_DEVICE":
      return parsePositiveInt(env.PEACH_1_DEVICE_PRICE_PAISE);
    case "PEACH_3_DEVICES":
      return parsePositiveInt(env.PEACH_3_DEVICES_PRICE_PAISE);
    case "PEACH_5_DEVICES":
      return parsePositiveInt(env.PEACH_5_DEVICES_PRICE_PAISE);
  }
}

export function getPublicPeachConfig(env: PeachEnv) {
  const currency = (env.PEACH_CURRENCY || "INR").toUpperCase();
  const tiers = (Object.keys(PEACH_TIERS) as PeachTierId[]).map((tierId) => {
    const meta = PEACH_TIERS[tierId];
    const amountPaise = getTierPricePaise(env, tierId);
    return {
      tier: tierId,
      label: meta.label,
      maxDevices: meta.maxDevices,
      subtitle: meta.subtitle,
      configured: Boolean(amountPaise && env.RAZORPAY_KEY_ID),
      amountPaise,
    };
  });
  return {
    edition: "Atmos Peach",
    currency,
    razorpayKeyId: env.RAZORPAY_KEY_ID || null,
    tiers,
  };
}

export async function createPeachOrder(
  env: PeachEnv,
  store: PeachStore,
  razorpay: RazorpayGateway,
  input: { email: string; tier: string },
): Promise<{
  orderId: string;
  tier: PeachTierId;
  maxDevices: number;
  amountPaise: number;
  currency: string;
  razorpayKeyId: string;
}> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("A valid email address is required for license delivery.");
  }
  if (!isValidPeachTier(input.tier)) {
    throw new Error("Invalid Atmos Peach tier selected.");
  }
  const tier = input.tier;
  const meta = PEACH_TIERS[tier];
  const amountPaise = getTierPricePaise(env, tier);
  const currency = (env.PEACH_CURRENCY || "INR").toUpperCase();

  if (!amountPaise || !env.RAZORPAY_KEY_ID) {
    throw new Error(`Pricing for ${meta.label} is not yet configured on the server.`);
  }

  const receipt = `peach_${meta.maxDevices}d_${Date.now()}`;
  const order = await razorpay.createOrder({
    amountPaise,
    currency,
    receipt,
    notes: {
      product: "atmos-peach",
      tier,
      maxDevices: String(meta.maxDevices),
      email: cleanEmail,
    },
  });

  await store.createOrder({
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    product: "atmos-peach",
    tier,
    maxDevices: meta.maxDevices,
    email: cleanEmail,
    status: "created",
    paymentId: null,
    keygenLicenseId: null,
    deliveryStatus: "pending",
  });

  return {
    orderId: order.id,
    tier,
    maxDevices: meta.maxDevices,
    amountPaise: order.amount,
    currency: order.currency,
    razorpayKeyId: env.RAZORPAY_KEY_ID,
  };
}

export async function verifyCheckoutPayment(
  env: PeachEnv,
  store: PeachStore,
  input: { orderId: string; paymentId: string; signature: string },
): Promise<{ verified: boolean; status: string }> {
  const secret = env.RAZORPAY_KEY_SECRET ?? "";
  const ok = await verifyRazorpayPaymentSignature({
    orderId: input.orderId,
    paymentId: input.paymentId,
    signature: input.signature,
    secret,
  });
  if (!ok) {
    return { verified: false, status: "signature_mismatch" };
  }
  const existing = await store.getOrder(input.orderId);
  if (!existing) {
    return { verified: false, status: "order_not_found" };
  }
  if (existing.status === "created") {
    await store.updateOrder(input.orderId, {
      status: "signature_verified",
      paymentId: input.paymentId,
    });
  }
  return { verified: true, status: existing.status === "paid" ? "paid" : "awaiting_webhook" };
}

export async function handleRazorpayWebhook(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  mailer: EmailGateway,
  input: { rawBody: string; signature: string; eventId: string },
): Promise<{ status: number; outcome: string }> {
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET ?? "";
  const sigValid = await verifyRazorpayWebhookSignature({
    rawBody: input.rawBody,
    signature: input.signature,
    webhookSecret,
  });
  if (!sigValid) {
    return { status: 401, outcome: "invalid_webhook_signature" };
  }

  if (input.eventId && (await store.hasWebhookEvent(input.eventId))) {
    return { status: 200, outcome: "duplicate_event_ignored" };
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
          notes?: Record<string, string>;
        };
      };
    };
  };
  try {
    payload = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, outcome: "invalid_json" };
  }

  const eventType = payload.event ?? "";
  if (eventType !== "payment.captured" && eventType !== "order.paid") {
    if (input.eventId) await store.recordWebhookEvent(input.eventId, eventType);
    return { status: 200, outcome: "ignored_event" };
  }

  const payment = payload.payload?.payment?.entity;
  if (!payment?.id || !payment.order_id) {
    return { status: 400, outcome: "missing_payment_fields" };
  }

  const order = await store.getOrder(payment.order_id);
  if (!order) {
    return { status: 404, outcome: "order_not_found" };
  }

  if (payment.status !== "captured") {
    await store.updateOrder(order.orderId, { status: "failed", paymentId: payment.id });
    return { status: 200, outcome: "payment_not_captured" };
  }

  if (
    payment.amount !== order.amountPaise ||
    (payment.currency ?? "").toUpperCase() !== order.currency
  ) {
    await store.updateOrder(order.orderId, { status: "failed", paymentId: payment.id });
    return { status: 422, outcome: "amount_or_currency_mismatch" };
  }

  if (order.keygenLicenseId) {
    if (input.eventId) await store.recordWebhookEvent(input.eventId, eventType);
    return { status: 200, outcome: "license_already_issued" };
  }

  const issued = await keygen.createPerpetualPeachLicense({
    email: order.email,
    tier: order.tier,
    maxDevices: order.maxDevices,
    orderId: order.orderId,
    paymentId: payment.id,
  });

  await store.updateOrder(order.orderId, {
    status: "paid",
    paymentId: payment.id,
    keygenLicenseId: issued.licenseId,
  });

  try {
    await mailer.sendPeachLicenseEmail({
      to: order.email,
      tier: order.tier,
      maxDevices: order.maxDevices,
      licenseKey: issued.licenseKey,
      orderId: order.orderId,
    });
    await store.updateOrder(order.orderId, { deliveryStatus: "sent" });
  } catch {
    await store.updateOrder(order.orderId, { deliveryStatus: "failed" });
  }

  if (input.eventId) {
    await store.recordWebhookEvent(input.eventId, eventType);
  }
  return { status: 200, outcome: "license_issued" };
}

export async function requestManageLink(
  env: PeachEnv,
  store: PeachStore,
  mailer: EmailGateway,
  email: string,
): Promise<{ ok: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const order = await store.getPaidOrderByEmail(cleanEmail);
  if (!order?.keygenLicenseId) {
    return { ok: true };
  }
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const tokenHash = await sha256Hex(token);
  const expiresAt = Math.floor(Date.now() / 1000) + 1800;
  await store.saveManageToken(tokenHash, cleanEmail, expiresAt);

  const siteUrl = (env.PUBLIC_SITE_URL || "https://a5mos.vercel.app").replace(/\/+$/, "");
  await mailer.sendManageLinkEmail({
    to: cleanEmail,
    manageUrl: `${siteUrl}/manage?token=${token}`,
  });
  return { ok: true };
}

export async function resolveManageSession(
  store: PeachStore,
  keygen: KeygenAdminGateway,
  token: string,
): Promise<{ email: string; license: CustomerLicenseSummary } | null> {
  if (!token) return null;
  const tokenHash = await sha256Hex(token.trim());
  const rec = await store.getManageToken(tokenHash);
  if (!rec || rec.expiresAt < Math.floor(Date.now() / 1000)) {
    return null;
  }
  const order = await store.getPaidOrderByEmail(rec.email);
  if (!order?.keygenLicenseId) return null;
  const license = await keygen.listLicenseDevices(order.keygenLicenseId);
  return {
    email: rec.email,
    license: {
      ...license,
      tier: license.tier ?? order.tier,
      maxDevices: license.maxDevices || order.maxDevices,
    },
  };
}

export async function deactivateCustomerDevice(
  store: PeachStore,
  keygen: KeygenAdminGateway,
  token: string,
  machineId: string,
): Promise<{ ok: boolean; license?: CustomerLicenseSummary }> {
  const session = await resolveManageSession(store, keygen, token);
  if (!session) return { ok: false };
  await keygen.deactivateDevice(session.license.licenseId, machineId);
  const updated = await keygen.listLicenseDevices(session.license.licenseId);
  return {
    ok: true,
    license: {
      ...updated,
      tier: updated.tier ?? session.license.tier,
      maxDevices: updated.maxDevices || session.license.maxDevices,
    },
  };
}
