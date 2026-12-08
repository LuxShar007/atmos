import type {
  FirebaseTokenVerifier,
  VerifiedFirebaseUser,
} from "./firebaseAdmin.js";

export type PeachTierId = "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";
export type PaddleEnvironment = "sandbox" | "production";

export class PaddleApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | null,
    public readonly detail: string,
    public readonly requestId: string | null = null,
    public readonly fieldErrors: Array<{ field?: string; message?: string }> = [],
  ) {
    super(detail);
    this.name = "PaddleApiError";
  }
}

export const MAX_PADDLE_WEBHOOK_AGE_SECS = 300;
export const MAX_PADDLE_WEBHOOK_FUTURE_SKEW_SECS = 60;
export const MAX_SENDGRID_WEBHOOK_AGE_SECS = 300;
export const MAX_SENDGRID_WEBHOOK_FUTURE_SKEW_SECS = 60;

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

export interface PeachPurchaseRecord {
  purchaseId: string;
  paddleTransactionId: string | null;
  paddleCustomerId?: string | null;
  paddlePriceId: string | null;
  amount: string | null;
  currency: string | null;
  product: "atmos-peach";
  tier: PeachTierId;
  maxDevices: number;
  email: string;
  firebaseUid?: string | null;
  claimedAt?: string | null;
  claimSource?: "checkout" | "link_token" | null;
  createdAt?: string | null;
  status: "pending" | "processing" | "fulfilled" | "failed";
  keygenLicenseId: string | null;
  deliveryStatus: "pending" | "accepted" | "delivered" | "bounced" | "failed";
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
  createPurchase(purchase: PeachPurchaseRecord): Promise<void>;
  getPurchase(purchaseId: string): Promise<PeachPurchaseRecord | null>;
  getPurchaseByTransactionId(transactionId: string): Promise<PeachPurchaseRecord | null>;
  claimPurchaseForFulfillment?(purchaseId: string, transactionId: string): Promise<boolean>;
  updatePurchase(purchaseId: string, patch: Partial<PeachPurchaseRecord>): Promise<void>;
  hasWebhookEvent(eventId: string): Promise<boolean>;
  recordWebhookEvent(eventId: string, eventType: string): Promise<void>;
  saveManageToken(tokenHash: string, email: string, expiresAt: number): Promise<void>;
  getManageToken(tokenHash: string): Promise<{ email: string; expiresAt: number } | null>;
  getFulfilledPurchaseByEmail(email: string): Promise<PeachPurchaseRecord | null>;
  upsertCustomer?(customerId: string, email: string, firebaseUid?: string | null): Promise<void>;
  getCustomerByEmail?(email: string): Promise<{ customerId: string; email: string } | null>;
  listPurchasesByFirebaseUid?(firebaseUid: string): Promise<PeachPurchaseRecord[]>;
  saveAccountLinkToken?(input: {
    tokenHash: string;
    orderId: string;
    email: string;
    requestedByUid: string;
    expiresAt: number;
  }): Promise<void>;
  consumeAccountLinkToken?(
    tokenHash: string,
    requestedByUid: string,
    nowSecs?: number,
  ): Promise<{ orderId: string; email: string } | null>;
  claimUnownedOrderForUid?(orderId: string, firebaseUid: string): Promise<boolean>;
  recordAuditEvent?(input: {
    eventType: string;
    firebaseUid: string;
    orderId?: string | null;
    detail?: string | null;
  }): Promise<void>;
}

export interface PaddleGateway {
  createTransaction(input: {
    priceId: string;
    email: string;
    purchaseId: string;
    tier: PeachTierId;
  }): Promise<{ transactionId: string }>;
  createCustomerPortalSession?(customerId: string): Promise<{ url: string }>;
}

export interface KeygenAdminGateway {
  createPerpetualPeachLicense(input: {
    email: string;
    tier: PeachTierId;
    maxDevices: number;
    purchaseId: string;
    transactionId: string;
  }): Promise<{ licenseId: string; licenseKey: string }>;
  listLicenseDevices(licenseId: string): Promise<CustomerLicenseSummary>;
  deactivateDevice(licenseId: string, machineId: string): Promise<void>;
  getLicenseById?(licenseId: string): Promise<{ licenseId: string; licenseKey: string } | null>;
}

export interface EmailGateway {
  sendPeachLicenseEmail(input: {
    to: string;
    tier: PeachTierId;
    maxDevices: number;
    licenseKey: string;
    purchaseId: string;
  }): Promise<void>;
  sendManageLinkEmail(input: {
    to: string;
    manageUrl: string;
  }): Promise<void>;
  sendFulfillmentFailureEmail?(input: {
    to: string;
    tier: PeachTierId;
    purchaseId: string;
    reason: string;
  }): Promise<void>;
  sendTestPeachLicenseEmail?(input: {
    to: string;
    tier: PeachTierId;
    maxDevices: number;
    testId: string;
  }): Promise<{ statusCode: number; messageId: string | null }>;
  sendAccountLinkEmail?(input: {
    to: string;
    orderId: string;
    linkUrl: string;
  }): Promise<void>;
}

export interface PeachEnv {
  PADDLE_ENVIRONMENT?: string;
  PADDLE_API_KEY?: string;
  PADDLE_CLIENT_TOKEN?: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_PRICE_ID_PEACH_1_DEVICE?: string;
  PADDLE_PRICE_ID_PEACH_3_DEVICES?: string;
  PADDLE_PRICE_ID_PEACH_5_DEVICES?: string;
  KEYGEN_ACCOUNT_ID?: string;
  KEYGEN_ADMIN_TOKEN?: string;
  KEYGEN_POLICY_PEACH_1_DEVICE?: string;
  KEYGEN_POLICY_PEACH_3_DEVICES?: string;
  KEYGEN_POLICY_PEACH_5_DEVICES?: string;
  SENDGRID_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_FROM_NAME?: string;
  EMAIL_REPLY_TO?: string;
  SENDGRID_FROM_EMAIL?: string;
  SENDGRID_FROM_NAME?: string;
  SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY?: string;
  PUBLIC_SITE_URL?: string;
}

export function isSendGridConfigured(env: PeachEnv): boolean {
  const apiKey = env.SENDGRID_API_KEY?.trim() ?? "";
  const fromEmail = (env.EMAIL_FROM ?? env.SENDGRID_FROM_EMAIL)?.trim() ?? "";
  return Boolean(apiKey && fromEmail);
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

/**
 * Verifies Paddle Billing `Paddle-Signature: ts=<unix>;h1=<hex>` over `${ts}:${rawBody}`
 * with timestamp replay protection and constant-time comparison.
 */
export async function verifyPaddleWebhookSignature(input: {
  rawBody: string;
  signatureHeader: string;
  webhookSecret: string;
  nowSecs?: number;
}): Promise<{ ok: boolean; reason?: string }> {
  if (!input.rawBody || !input.signatureHeader || !input.webhookSecret) {
    return { ok: false, reason: "missing_signature_or_secret" };
  }

  let tsStr: string | null = null;
  const h1List: string[] = [];
  for (const part of input.signatureHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === "ts") tsStr = v;
    if (k === "h1" && v) h1List.push(v.toLowerCase());
  }

  if (!tsStr || h1List.length === 0 || !/^\d+$/.test(tsStr)) {
    return { ok: false, reason: "malformed_signature_header" };
  }

  const ts = Number(tsStr);
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);
  if (now - ts > MAX_PADDLE_WEBHOOK_AGE_SECS || ts - now > MAX_PADDLE_WEBHOOK_FUTURE_SKEW_SECS) {
    return { ok: false, reason: "timestamp_outside_tolerance" };
  }

  const expected = await hmacSha256Hex(input.webhookSecret, `${tsStr}:${input.rawBody}`);
  const matched = h1List.some((h1) => timingSafeEqualHex(expected, h1));
  return matched ? { ok: true } : { ok: false, reason: "invalid_signature" };
}

export function resolvePaddleEnvironment(env: PeachEnv): PaddleEnvironment {
  const raw = env.PADDLE_ENVIRONMENT?.trim().toLowerCase();
  if (raw === "sandbox" || raw === "production") {
    return raw;
  }
  throw new Error("PADDLE_ENVIRONMENT must be explicitly set to 'sandbox' or 'production'.");
}

export function getPublicPaddleEnvironment(env: PeachEnv): PaddleEnvironment | null {
  const raw = env.PADDLE_ENVIRONMENT?.trim().toLowerCase();
  return raw === "sandbox" || raw === "production" ? raw : null;
}

export function getPaddlePriceIdForTier(env: PeachEnv, tier: PeachTierId): string | null {
  const raw =
    tier === "PEACH_1_DEVICE"
      ? env.PADDLE_PRICE_ID_PEACH_1_DEVICE
      : tier === "PEACH_3_DEVICES"
        ? env.PADDLE_PRICE_ID_PEACH_3_DEVICES
        : env.PADDLE_PRICE_ID_PEACH_5_DEVICES;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

export function resolveTierFromPaddlePriceId(env: PeachEnv, priceId: string): PeachTierId | null {
  const clean = priceId.trim();
  if (!clean) return null;
  if (env.PADDLE_PRICE_ID_PEACH_1_DEVICE?.trim() === clean) return "PEACH_1_DEVICE";
  if (env.PADDLE_PRICE_ID_PEACH_3_DEVICES?.trim() === clean) return "PEACH_3_DEVICES";
  if (env.PADDLE_PRICE_ID_PEACH_5_DEVICES?.trim() === clean) return "PEACH_5_DEVICES";
  return null;
}

export function getPublicPeachConfig(env: PeachEnv) {
  const environment = getPublicPaddleEnvironment(env);
  const clientToken = env.PADDLE_CLIENT_TOKEN?.trim() || null;
  const deliveryConfigured = isSendGridConfigured(env);
  const deliveryReadyForEnv = environment === "sandbox" || deliveryConfigured;
  const tiers = (Object.keys(PEACH_TIERS) as PeachTierId[]).map((tierId) => {
    const meta = PEACH_TIERS[tierId];
    const priceId = getPaddlePriceIdForTier(env, tierId);
    return {
      tier: tierId,
      label: meta.label,
      maxDevices: meta.maxDevices,
      subtitle: meta.subtitle,
      configured: Boolean(environment && priceId && clientToken && deliveryReadyForEnv),
      priceId,
    };
  });
  return {
    edition: "Atmos Peach",
    environment,
    paddleClientToken: clientToken,
    deliveryConfigured,
    checkoutEnabled: Boolean(environment && clientToken && deliveryReadyForEnv && tiers.every((t) => t.configured)),
    tiers,
  };
}

export async function createPeachCheckout(
  env: PeachEnv,
  store: PeachStore,
  paddle: PaddleGateway,
  input: { email: string; tier: string; firebaseUid?: string | null },
): Promise<{
  purchaseId: string;
  transactionId: string;
  tier: PeachTierId;
  maxDevices: number;
  environment: PaddleEnvironment;
  paddleClientToken: string;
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
  const priceId = getPaddlePriceIdForTier(env, tier);
  const clientToken = env.PADDLE_CLIENT_TOKEN?.trim();

  if (!priceId || !clientToken) {
    throw new Error(`Paddle price configuration for ${meta.label} is not yet set on the server.`);
  }

  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  const suffix = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const purchaseId = `peach_${meta.maxDevices}d_${Date.now()}_${suffix}`;

  await store.createPurchase({
    purchaseId,
    paddleTransactionId: null,
    paddlePriceId: priceId,
    amount: null,
    currency: null,
    product: "atmos-peach",
    tier,
    maxDevices: meta.maxDevices,
    email: cleanEmail,
    firebaseUid: input.firebaseUid ?? null,
    claimedAt: input.firebaseUid ? new Date().toISOString() : null,
    claimSource: input.firebaseUid ? "checkout" : null,
    status: "pending",
    keygenLicenseId: null,
    deliveryStatus: "pending",
  });

  let tx: { transactionId: string };
  try {
    tx = await paddle.createTransaction({
      priceId,
      email: cleanEmail,
      purchaseId,
      tier,
    });
  } catch (err) {
    await store.updatePurchase(purchaseId, { status: "failed" });
    throw err;
  }

  await store.updatePurchase(purchaseId, {
    paddleTransactionId: tx.transactionId,
  });

  return {
    purchaseId,
    transactionId: tx.transactionId,
    tier,
    maxDevices: meta.maxDevices,
    environment: resolvePaddleEnvironment(env),
    paddleClientToken: clientToken,
  };
}

export async function handlePaddleWebhook(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  mailer: EmailGateway | null,
  input: { rawBody: string; signatureHeader: string; nowSecs?: number },
): Promise<{ status: number; outcome: string }> {
  const paddleEnv = getPublicPaddleEnvironment(env);
  if (!paddleEnv) {
    return { status: 503, outcome: "paddle_environment_not_configured" };
  }
  if (paddleEnv === "production" && !mailer) {
    return { status: 503, outcome: "production_email_not_configured" };
  }

  const webhookSecret = env.PADDLE_WEBHOOK_SECRET ?? "";
  const sigCheck = await verifyPaddleWebhookSignature({
    rawBody: input.rawBody,
    signatureHeader: input.signatureHeader,
    webhookSecret,
    nowSecs: input.nowSecs,
  });
  if (!sigCheck.ok) {
    return { status: 401, outcome: sigCheck.reason ?? "invalid_webhook_signature" };
  }

  let payload: {
    event_id?: string;
    event_type?: string;
    data?: {
      id?: string;
      status?: string;
      currency_code?: string;
      customer_id?: string;
      email?: string;
      customer?: { id?: string; email?: string };
      custom_data?: { purchase_id?: string; tier?: string };
      details?: { totals?: { total?: string } };
      items?: Array<{ price?: { id?: string }; quantity?: number }>;
    };
  };
  try {
    payload = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, outcome: "invalid_json" };
  }

  const eventId = payload.event_id?.trim() ?? "";
  const eventType = payload.event_type?.trim() ?? "";
  if (!eventId || !eventType) {
    return { status: 400, outcome: "missing_event_metadata" };
  }

  if (await store.hasWebhookEvent(eventId)) {
    return { status: 200, outcome: "duplicate_event_ignored" };
  }

  if (eventType === "customer.created" || eventType === "customer.updated") {
    const custId = payload.data?.id?.trim();
    const custEmail = payload.data?.email?.trim().toLowerCase();
    if (custId && custEmail && store.upsertCustomer) {
      await store.upsertCustomer(custId, custEmail);
    }
    await store.recordWebhookEvent(eventId, eventType);
    return { status: 200, outcome: "customer_synced" };
  }

  if (eventType === "transaction.payment_failed" || eventType === "transaction.canceled") {
    const txId = payload.data?.id;
    const purchaseId = payload.data?.custom_data?.purchase_id;
    const purchase =
      (purchaseId ? await store.getPurchase(purchaseId) : null) ??
      (txId ? await store.getPurchaseByTransactionId(txId) : null);
    if (purchase && purchase.status === "pending") {
      await store.updatePurchase(purchase.purchaseId, { status: "failed" });
      if (eventType === "transaction.payment_failed" && mailer?.sendFulfillmentFailureEmail) {
        try {
          await mailer.sendFulfillmentFailureEmail({
            to: purchase.email,
            tier: purchase.tier,
            purchaseId: purchase.purchaseId,
            reason: "Your payment could not be completed. No license was issued and you were not charged.",
          });
        } catch {
          // Non-fatal: webhook status stays 200
        }
      }
    }
    await store.recordWebhookEvent(eventId, eventType);
    return { status: 200, outcome: "transaction_not_completed" };
  }

  if (eventType !== "transaction.completed") {
    await store.recordWebhookEvent(eventId, eventType);
    return { status: 200, outcome: "ignored_event" };
  }

  const tx = payload.data;
  if (!tx?.id || tx.status !== "completed") {
    return { status: 200, outcome: "transaction_incomplete" };
  }

  const priceId = tx.items?.[0]?.price?.id ?? "";
  const authoritativeTier = resolveTierFromPaddlePriceId(env, priceId);
  if (!authoritativeTier) {
    return { status: 422, outcome: "unmapped_paddle_price_id" };
  }
  const tierMeta = PEACH_TIERS[authoritativeTier];

  const purchaseId = tx.custom_data?.purchase_id ?? "";
  const purchase =
    (purchaseId ? await store.getPurchase(purchaseId) : null) ??
    (await store.getPurchaseByTransactionId(tx.id));
  if (!purchase) {
    return { status: 404, outcome: "purchase_not_found" };
  }

  if (purchase.paddlePriceId && purchase.paddlePriceId !== priceId) {
    return { status: 422, outcome: "price_id_mismatch" };
  }

  if (purchase.keygenLicenseId) {
    const alreadyAcceptedOrDelivered =
      purchase.deliveryStatus === "accepted" || purchase.deliveryStatus === "delivered";
    if (mailer && !alreadyAcceptedOrDelivered && keygen.getLicenseById) {
      const existing = await keygen.getLicenseById(purchase.keygenLicenseId);
      if (existing?.licenseKey) {
        try {
          await mailer.sendPeachLicenseEmail({
            to: purchase.email,
            tier: purchase.tier,
            maxDevices: purchase.maxDevices,
            licenseKey: existing.licenseKey,
            purchaseId: purchase.purchaseId,
          });
          await store.updatePurchase(purchase.purchaseId, { deliveryStatus: "accepted" });
        } catch {
          await store.updatePurchase(purchase.purchaseId, { deliveryStatus: "failed" });
        }
      }
    }
    await store.recordWebhookEvent(eventId, eventType);
    return { status: 200, outcome: "license_already_issued" };
  }

  if (store.claimPurchaseForFulfillment) {
    const claimed = await store.claimPurchaseForFulfillment(purchase.purchaseId, tx.id);
    if (!claimed) {
      const latest = await store.getPurchase(purchase.purchaseId);
      if (latest?.keygenLicenseId) {
        await store.recordWebhookEvent(eventId, eventType);
        return { status: 200, outcome: "license_already_issued" };
      }
      return { status: 409, outcome: "fulfillment_in_progress" };
    }
  }

  // Provision Keygen license BEFORE marking purchase fulfilled so failures allow safe webhook retries
  let issued: { licenseId: string; licenseKey: string };
  try {
    issued = await keygen.createPerpetualPeachLicense({
      email: purchase.email,
      tier: authoritativeTier,
      maxDevices: tierMeta.maxDevices,
      purchaseId: purchase.purchaseId,
      transactionId: tx.id,
    });
  } catch (err) {
    await store.updatePurchase(purchase.purchaseId, { status: "pending" });
    throw err;
  }

  const customerId = tx.customer_id ?? tx.customer?.id ?? null;
  if (customerId && store.upsertCustomer) {
    await store.upsertCustomer(customerId, purchase.email, purchase.firebaseUid ?? null);
  }

  await store.updatePurchase(purchase.purchaseId, {
    status: "fulfilled",
    paddleTransactionId: tx.id,
    paddleCustomerId: customerId,
    paddlePriceId: priceId,
    tier: authoritativeTier,
    maxDevices: tierMeta.maxDevices,
    currency: tx.currency_code ?? null,
    amount: tx.details?.totals?.total ?? null,
    keygenLicenseId: issued.licenseId,
    ...(mailer ? {} : { deliveryStatus: "pending" }),
  });
  await store.recordWebhookEvent(eventId, eventType);

  if (!mailer) {
    return { status: 200, outcome: "license_issued_email_pending" };
  }

  try {
    await mailer.sendPeachLicenseEmail({
      to: purchase.email,
      tier: authoritativeTier,
      maxDevices: tierMeta.maxDevices,
      licenseKey: issued.licenseKey,
      purchaseId: purchase.purchaseId,
    });
    await store.updatePurchase(purchase.purchaseId, { deliveryStatus: "accepted" });
  } catch {
    await store.updatePurchase(purchase.purchaseId, { deliveryStatus: "failed" });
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
  const purchase = await store.getFulfilledPurchaseByEmail(cleanEmail);
  if (!purchase?.keygenLicenseId) {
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

  const siteUrl = (env.PUBLIC_SITE_URL || "https://a5mosstdio.vercel.app").replace(/\/+$/, "");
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
  const purchase = await store.getFulfilledPurchaseByEmail(rec.email);
  if (!purchase?.keygenLicenseId) return null;
  const license = await keygen.listLicenseDevices(purchase.keygenLicenseId);
  return {
    email: rec.email,
    license: {
      ...license,
      tier: license.tier ?? purchase.tier,
      maxDevices: license.maxDevices || purchase.maxDevices,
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

export async function createAuthenticatedPortalSession(
  store: PeachStore,
  paddle: PaddleGateway,
  token: string,
): Promise<{ url: string }> {
  if (!token) {
    throw new Error("Authentication token is required.");
  }
  const tokenHash = await sha256Hex(token.trim());
  const rec = await store.getManageToken(tokenHash);
  if (!rec || rec.expiresAt < Math.floor(Date.now() / 1000)) {
    throw new Error("Invalid or expired management session.");
  }
  const purchase = await store.getFulfilledPurchaseByEmail(rec.email);
  const cust = store.getCustomerByEmail ? await store.getCustomerByEmail(rec.email) : null;
  const customerId = cust?.customerId ?? purchase?.paddleCustomerId;
  if (!customerId) {
    throw new Error("No Paddle customer record found for this account yet.");
  }
  if (!paddle.createCustomerPortalSession) {
    throw new Error("Customer portal is not supported by the active payment adapter.");
  }
  return paddle.createCustomerPortalSession(customerId);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function readDerInteger32(
  der: Uint8Array,
  offset: number,
): { bytes: Uint8Array; nextOffset: number } | null {
  if (offset + 2 > der.length || der[offset] !== 0x02) {
    return null;
  }
  const len = der[offset + 1]!;
  if (len < 1 || (len & 0x80) !== 0 || offset + 2 + len > der.length) {
    return null;
  }
  const val = der.subarray(offset + 2, offset + 2 + len);
  // Reject negative DER integers (high bit set without leading 0x00 sign byte).
  if ((val[0]! & 0x80) !== 0) {
    return null;
  }
  // Reject non-minimal DER leading zero padding.
  if (len > 1 && val[0] === 0x00 && (val[1]! & 0x80) === 0) {
    return null;
  }
  const stripped = val[0] === 0x00 && len > 1 ? val.subarray(1) : val;
  if (stripped.length > 32) {
    return null;
  }
  const out = new Uint8Array(32);
  out.set(stripped, 32 - stripped.length);
  return { bytes: out, nextOffset: offset + 2 + len };
}

export function derEcdsaToP1363(der: Uint8Array): Uint8Array | null {
  if (der.length < 8 || der[0] !== 0x30) {
    return null;
  }
  const seqLen = der[1]!;
  if ((seqLen & 0x80) !== 0 || 2 + seqLen !== der.length) {
    return null;
  }
  const r = readDerInteger32(der, 2);
  if (!r) {
    return null;
  }
  const s = readDerInteger32(der, r.nextOffset);
  if (!s || s.nextOffset !== der.length) {
    return null;
  }
  const out = new Uint8Array(64);
  out.set(r.bytes, 0);
  out.set(s.bytes, 32);
  return out;
}

export async function verifySendGridEventSignature(input: {
  publicKeyPemOrBase64: string;
  rawBody: string;
  signatureBase64: string;
  timestamp: string;
  nowSecs?: number;
}): Promise<boolean> {
  if (
    !input.publicKeyPemOrBase64.trim() ||
    !input.rawBody ||
    !input.signatureBase64.trim() ||
    !/^\d+$/.test(input.timestamp.trim())
  ) {
    return false;
  }
  const ts = Number(input.timestamp.trim());
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);
  if (
    !Number.isFinite(ts) ||
    now - ts > MAX_SENDGRID_WEBHOOK_AGE_SECS ||
    ts - now > MAX_SENDGRID_WEBHOOK_FUTURE_SKEW_SECS
  ) {
    return false;
  }
  try {
    const keyBytes = base64ToUint8Array(input.publicKeyPemOrBase64);
    const derBytes = base64ToUint8Array(input.signatureBase64);
    const p1363Sig = derEcdsaToP1363(derBytes);
    if (!p1363Sig) {
      return false;
    }
    const key = await crypto.subtle.importKey(
      "spki",
      keyBytes.buffer as ArrayBuffer,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const payload = new TextEncoder().encode(`${input.timestamp.trim()}${input.rawBody}`);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      p1363Sig.buffer as ArrayBuffer,
      payload,
    );
  } catch {
    return false;
  }
}

export interface SendGridWebhookEventItem {
  event?: string;
  purchaseId?: string;
  custom_args?: { purchaseId?: string; testId?: string; testMode?: string };
  unique_args?: { purchaseId?: string; testId?: string; testMode?: string };
  sg_event_id?: string;
}

export async function sendSafeTestPeachLicenseEmail(
  env: PeachEnv,
  mailer: EmailGateway | null,
  input: { to: string; tier?: PeachTierId },
): Promise<
  | { ok: true; statusCode: number; messageId: string | null; testId: string }
  | { ok: false; error: string }
> {
  if (!isSendGridConfigured(env) || !mailer?.sendTestPeachLicenseEmail) {
    return { ok: false, error: "SendGrid email delivery is not configured." };
  }
  const raw = input.to ?? "";
  if (/[\r\n,;]/.test(raw)) {
    return { ok: false, error: "A single valid recipient email address is required." };
  }
  const cleanEmail = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: "A single valid recipient email address is required." };
  }
  const tier: PeachTierId = input.tier && isValidPeachTier(input.tier) ? input.tier : "PEACH_1_DEVICE";
  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  const hex = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const testId = `test_peach_${hex}`;
  const res = await mailer.sendTestPeachLicenseEmail({
    to: cleanEmail,
    tier,
    maxDevices: PEACH_TIERS[tier].maxDevices,
    testId,
  });
  return {
    ok: true,
    statusCode: res.statusCode,
    messageId: res.messageId,
    testId,
  };
}

export async function handleSendGridEventWebhook(
  env: PeachEnv,
  store: PeachStore,
  input: {
    rawBody: string;
    signatureHeader: string;
    timestampHeader: string;
    nowSecs?: number;
  },
): Promise<{ status: number; processed: number }> {
  const pubKey = env.SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY?.trim() ?? "";
  if (!pubKey) {
    return { status: 503, processed: 0 };
  }
  if (!input.rawBody) {
    return { status: 400, processed: 0 };
  }
  const ok = await verifySendGridEventSignature({
    publicKeyPemOrBase64: pubKey,
    rawBody: input.rawBody,
    signatureBase64: input.signatureHeader,
    timestamp: input.timestampHeader,
    nowSecs: input.nowSecs,
  });
  if (!ok) {
    return { status: 401, processed: 0 };
  }

  let events: SendGridWebhookEventItem[];
  try {
    const parsed = JSON.parse(input.rawBody);
    if (!Array.isArray(parsed)) return { status: 400, processed: 0 };
    events = parsed;
  } catch {
    return { status: 400, processed: 0 };
  }

  let processed = 0;
  for (const ev of events) {
    const purchaseId = (
      ev.custom_args?.purchaseId ??
      ev.unique_args?.purchaseId ??
      ev.purchaseId
    )?.trim();
    const testId = (ev.custom_args?.testId ?? ev.unique_args?.testId)?.trim();
    const isTestEvent =
      ev.custom_args?.testMode === "true" ||
      ev.unique_args?.testMode === "true" ||
      Boolean(purchaseId?.startsWith("test_peach_")) ||
      Boolean(testId?.startsWith("test_peach_"));
    const kind = ev.event?.trim().toLowerCase();
    if (!kind || (!purchaseId && !testId)) continue;

    const sgEventId = ev.sg_event_id?.trim();
    const dedupeKey = sgEventId ? `sg:${sgEventId}` : null;
    if (dedupeKey && (await store.hasWebhookEvent(dedupeKey))) {
      continue;
    }

    if (isTestEvent) {
      if (kind === "delivered" || kind === "bounce" || kind === "dropped" || kind === "deferred") {
        const refId = testId ?? purchaseId ?? "unknown";
        const key = dedupeKey ?? `sg_test:${refId}:${kind}`;
        await store.recordWebhookEvent(key, `sendgrid.test.${kind}`);
        console.info(`[sendgrid:test] event=${kind} testId=${refId}`);
        processed += 1;
      }
      continue;
    }

    if (!purchaseId) continue;
    const purchase = await store.getPurchase(purchaseId);
    if (!purchase) continue;

    const cur = purchase.deliveryStatus;
    if (kind === "delivered") {
      if (cur !== "delivered") {
        await store.updatePurchase(purchaseId, { deliveryStatus: "delivered" });
      }
      if (dedupeKey) await store.recordWebhookEvent(dedupeKey, "sendgrid.delivered");
      processed += 1;
    } else if (kind === "bounce" || kind === "dropped") {
      if (cur !== "delivered" && cur !== "bounced") {
        await store.updatePurchase(purchaseId, { deliveryStatus: "bounced" });
      }
      if (dedupeKey) await store.recordWebhookEvent(dedupeKey, `sendgrid.${kind}`);
      processed += 1;
    } else if (kind === "deferred") {
      if (cur === "pending" || cur === "failed") {
        await store.updatePurchase(purchaseId, { deliveryStatus: "accepted" });
      }
      if (dedupeKey) await store.recordWebhookEvent(dedupeKey, "sendgrid.deferred");
      processed += 1;
    }
  }
  return { status: 200, processed };
}

export async function requireVerifiedFirebaseUser(
  verifier: FirebaseTokenVerifier | null,
  bearerToken: string | null,
  opts: { requireEmailVerified?: boolean } = {},
): Promise<
  | { ok: true; user: VerifiedFirebaseUser }
  | { ok: false; status: 401 | 403 | 503; error: string }
> {
  if (!verifier) {
    return { ok: false, status: 503, error: "Firebase authentication is not configured on the server." };
  }
  if (!bearerToken) {
    return { ok: false, status: 401, error: "Authentication required. Please sign in." };
  }
  const user = await verifier.verifyIdToken(bearerToken);
  if (!user) {
    return { ok: false, status: 401, error: "Invalid or expired authentication session." };
  }
  if (opts.requireEmailVerified !== false && !user.emailVerified) {
    return {
      ok: false,
      status: 403,
      error: "Please verify your email address before accessing Atmos Peach licensing.",
    };
  }
  return { ok: true, user };
}

export async function getAccountSummary(
  store: PeachStore,
  keygen: KeygenAdminGateway | null,
  user: VerifiedFirebaseUser,
) {
  const purchases = store.listPurchasesByFirebaseUid
    ? await store.listPurchasesByFirebaseUid(user.uid)
    : [];
  const fulfilled = purchases.find((p) => p.status === "fulfilled" && p.keygenLicenseId) ?? null;
  let activeLicense: (CustomerLicenseSummary & { orderId: string; purchasedAt: string | null }) | null = null;
  if (fulfilled?.keygenLicenseId && keygen) {
    try {
      const summary = await keygen.listLicenseDevices(fulfilled.keygenLicenseId);
      activeLicense = {
        ...summary,
        tier: summary.tier ?? fulfilled.tier,
        maxDevices: summary.maxDevices || fulfilled.maxDevices,
        orderId: fulfilled.purchaseId,
        purchasedAt: fulfilled.createdAt ?? null,
      };
    } catch {
      activeLicense = {
        licenseId: fulfilled.keygenLicenseId,
        tier: fulfilled.tier,
        licenseKeyMasked: "PEACH-****",
        maxDevices: fulfilled.maxDevices,
        devices: [],
        orderId: fulfilled.purchaseId,
        purchasedAt: fulfilled.createdAt ?? null,
      };
    }
  }
  return {
    user: {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      displayName: user.displayName,
      provider: user.provider,
      createdAt: user.createdAt,
    },
    purchases: purchases.map((p) => ({
      orderId: p.purchaseId,
      tier: p.tier,
      maxDevices: p.maxDevices,
      status: p.status,
      deliveryStatus: p.deliveryStatus,
      amount: p.amount,
      currency: p.currency,
      createdAt: p.createdAt ?? null,
      claimedAt: p.claimedAt ?? null,
      hasLicense: Boolean(p.keygenLicenseId),
    })),
    activeLicense,
  };
}

export async function recoverAccountLicense(
  store: PeachStore,
  keygen: KeygenAdminGateway,
  user: VerifiedFirebaseUser,
  orderId: string,
): Promise<
  | { ok: true; orderId: string; licenseKey: string; tier: PeachTierId; maxDevices: number }
  | { ok: false; status: 400 | 403 | 404 | 502; error: string }
> {
  const cleanId = orderId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: "Order ID is required." };
  }
  const purchase = await store.getPurchase(cleanId);
  if (!purchase) {
    return { ok: false, status: 404, error: "Order not found." };
  }
  if (!purchase.firebaseUid || purchase.firebaseUid !== user.uid) {
    return { ok: false, status: 403, error: "You are not authorized to access this license." };
  }
  if (purchase.status !== "fulfilled" || !purchase.keygenLicenseId || !keygen.getLicenseById) {
    return { ok: false, status: 404, error: "No active license is available for this order." };
  }
  const lic = await keygen.getLicenseById(purchase.keygenLicenseId);
  if (!lic?.licenseKey) {
    return { ok: false, status: 502, error: "Unable to retrieve license key from Keygen." };
  }
  await store.recordAuditEvent?.({
    eventType: "license_recovered",
    firebaseUid: user.uid,
    orderId: purchase.purchaseId,
    detail: `tier=${purchase.tier}`,
  });
  return {
    ok: true,
    orderId: purchase.purchaseId,
    licenseKey: lic.licenseKey,
    tier: purchase.tier,
    maxDevices: purchase.maxDevices,
  };
}

export async function deactivateAccountDevice(
  store: PeachStore,
  keygen: KeygenAdminGateway,
  user: VerifiedFirebaseUser,
  orderId: string,
  machineId: string,
): Promise<
  | { ok: true; license: CustomerLicenseSummary }
  | { ok: false; status: 400 | 403 | 404; error: string }
> {
  const cleanOrderId = orderId.trim();
  const cleanMachineId = machineId.trim();
  if (!cleanOrderId || !cleanMachineId) {
    return { ok: false, status: 400, error: "Order ID and machine ID are required." };
  }
  const purchase = await store.getPurchase(cleanOrderId);
  if (!purchase) {
    return { ok: false, status: 404, error: "Order not found." };
  }
  if (!purchase.firebaseUid || purchase.firebaseUid !== user.uid) {
    return { ok: false, status: 403, error: "You are not authorized to manage this order." };
  }
  if (!purchase.keygenLicenseId) {
    return { ok: false, status: 404, error: "No license associated with this order." };
  }
  await keygen.deactivateDevice(purchase.keygenLicenseId, cleanMachineId);
  await store.recordAuditEvent?.({
    eventType: "device_deactivated",
    firebaseUid: user.uid,
    orderId: purchase.purchaseId,
    detail: `machineId=${cleanMachineId}`,
  });
  const updated = await keygen.listLicenseDevices(purchase.keygenLicenseId);
  return {
    ok: true,
    license: {
      ...updated,
      tier: updated.tier ?? purchase.tier,
      maxDevices: updated.maxDevices || purchase.maxDevices,
    },
  };
}

export async function createAccountPortalSession(
  store: PeachStore,
  paddle: PaddleGateway,
  user: VerifiedFirebaseUser,
): Promise<{ url: string }> {
  const purchases = store.listPurchasesByFirebaseUid
    ? await store.listPurchasesByFirebaseUid(user.uid)
    : [];
  const withCust = purchases.find((p) => p.paddleCustomerId);
  const customerId = withCust?.paddleCustomerId ?? null;
  if (!customerId) {
    throw new Error("No Paddle customer record found for this account yet.");
  }
  if (!paddle.createCustomerPortalSession) {
    throw new Error("Customer portal is not supported by the active payment adapter.");
  }
  return paddle.createCustomerPortalSession(customerId);
}

export async function requestAccountOrderLink(
  env: PeachEnv,
  store: PeachStore,
  mailer: EmailGateway,
  user: VerifiedFirebaseUser,
  orderOrTxnId: string,
): Promise<{ ok: true } | { ok: false; status: 400 | 403 | 404 | 409; error: string }> {
  const ref = orderOrTxnId.trim();
  if (!ref) {
    return { ok: false, status: 400, error: "Order ID or Paddle transaction ID is required." };
  }
  if (!mailer.sendAccountLinkEmail || !store.saveAccountLinkToken) {
    return { ok: false, status: 400, error: "Account linking is not available." };
  }
  const purchase = (await store.getPurchase(ref)) ?? (await store.getPurchaseByTransactionId(ref));
  if (!purchase || purchase.status !== "fulfilled") {
    return { ok: false, status: 404, error: "No eligible fulfilled order was found for that reference." };
  }
  if (purchase.firebaseUid) {
    return { ok: false, status: 409, error: "This order is already linked to an Atmos Account." };
  }
  if (purchase.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
    return {
      ok: false,
      status: 403,
      error: "This order belongs to a different email address than your signed-in account.",
    };
  }
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const rawToken = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = Math.floor(Date.now() / 1000) + 900;
  await store.saveAccountLinkToken({
    tokenHash,
    orderId: purchase.purchaseId,
    email: purchase.email,
    requestedByUid: user.uid,
    expiresAt,
  });
  const siteUrl = (env.PUBLIC_SITE_URL || "https://a5mosstdio.vercel.app").replace(/\/+$/, "");
  await mailer.sendAccountLinkEmail({
    to: purchase.email,
    orderId: purchase.purchaseId,
    linkUrl: `${siteUrl}/account?linkToken=${rawToken}`,
  });
  return { ok: true };
}

export async function confirmAccountOrderLink(
  store: PeachStore,
  user: VerifiedFirebaseUser,
  rawToken: string,
  nowSecs?: number,
): Promise<{ ok: true; orderId: string } | { ok: false; status: 400 | 401 | 409; error: string }> {
  const clean = rawToken.trim();
  if (!clean) {
    return { ok: false, status: 400, error: "Link token is required." };
  }
  if (!store.consumeAccountLinkToken || !store.claimUnownedOrderForUid) {
    return { ok: false, status: 400, error: "Account linking is not available." };
  }
  const tokenHash = await sha256Hex(clean);
  const consumed = await store.consumeAccountLinkToken(tokenHash, user.uid, nowSecs);
  if (!consumed) {
    return { ok: false, status: 401, error: "Invalid, expired, or already-used account link token." };
  }
  const claimed = await store.claimUnownedOrderForUid(consumed.orderId, user.uid);
  if (!claimed) {
    return { ok: false, status: 409, error: "This order has already been claimed by an account." };
  }
  await store.recordAuditEvent?.({
    eventType: "order_linked",
    firebaseUid: user.uid,
    orderId: consumed.orderId,
    detail: "claim_source=link_token",
  });
  return { ok: true, orderId: consumed.orderId };
}
