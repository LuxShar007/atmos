import { describe, expect, it, vi } from "vitest";
import sgMail from "@sendgrid/mail";
import {
  confirmAccountOrderLink,
  createAuthenticatedPortalSession,
  createPeachCheckout,
  deactivateAccountDevice,
  deactivateCustomerDevice,
  derEcdsaToP1363,
  getAccountSummary,
  getPublicPeachConfig,
  handlePaddleWebhook,
  handleSendGridEventWebhook,
  hmacSha256Hex,
  PaddleApiError,
  recoverAccountLicense,
  requestAccountOrderLink,
  requestManageLink,
  requireVerifiedFirebaseUser,
  resolveManageSession,
  resolvePaddleEnvironment,
  resolveTierFromPaddlePriceId,
  sendSafeTestPeachLicenseEmail,
  verifySendGridEventSignature,
  type CustomerDevice,
  type EmailGateway,
  type KeygenAdminGateway,
  type PaddleGateway,
  type PeachEnv,
  type PeachPurchaseRecord,
  type PeachStore,
} from "../api/_lib/peachBackend";
import type { VerifiedFirebaseUser } from "../api/_lib/firebaseAdmin";
import {
  createSendGridGatewayFromEnv,
  parsePaddleApiError,
  SendGridEmailGateway,
} from "../api/_lib/vercelAdapters";
import { checkRateLimit, readStrictRawBody } from "../api/_lib/vercelTypes";

class InMemoryPeachStore implements PeachStore {
  purchases = new Map<string, PeachPurchaseRecord>();
  customers = new Map<string, string>();
  events = new Set<string>();
  tokens = new Map<string, { email: string; expiresAt: number }>();
  linkTokens = new Map<
    string,
    { orderId: string; email: string; requestedByUid: string; expiresAt: number; used: boolean }
  >();
  auditEvents: Array<{ eventType: string; firebaseUid: string; orderId?: string | null }> = [];

  async createPurchase(purchase: PeachPurchaseRecord) {
    this.purchases.set(purchase.purchaseId, { ...purchase });
  }
  async getPurchase(purchaseId: string) {
    return this.purchases.get(purchaseId) ?? null;
  }
  async getPurchaseByTransactionId(transactionId: string) {
    for (const p of this.purchases.values()) {
      if (p.paddleTransactionId === transactionId) return p;
    }
    return null;
  }
  async claimPurchaseForFulfillment(purchaseId: string, transactionId: string) {
    const cur = this.purchases.get(purchaseId);
    if (!cur || (cur.status !== "pending" && cur.status !== "failed") || cur.keygenLicenseId) {
      return false;
    }
    this.purchases.set(purchaseId, {
      ...cur,
      status: "processing",
      paddleTransactionId: cur.paddleTransactionId ?? transactionId,
    });
    return true;
  }
  async updatePurchase(purchaseId: string, patch: Partial<PeachPurchaseRecord>) {
    const cur = this.purchases.get(purchaseId);
    if (cur) this.purchases.set(purchaseId, { ...cur, ...patch });
  }
  async hasWebhookEvent(eventId: string) {
    return this.events.has(eventId);
  }
  async recordWebhookEvent(eventId: string) {
    this.events.add(eventId);
  }
  async saveManageToken(tokenHash: string, email: string, expiresAt: number) {
    this.tokens.set(tokenHash, { email, expiresAt });
  }
  async getManageToken(tokenHash: string) {
    return this.tokens.get(tokenHash) ?? null;
  }
  async getFulfilledPurchaseByEmail(email: string) {
    for (const p of this.purchases.values()) {
      if (p.email === email && p.status === "fulfilled" && p.keygenLicenseId) return p;
    }
    return null;
  }
  async upsertCustomer(customerId: string, email: string) {
    this.customers.set(customerId, email);
  }
  async getCustomerByEmail(email: string) {
    for (const [customerId, e] of this.customers.entries()) {
      if (e === email) return { customerId, email: e };
    }
    return null;
  }
  async listPurchasesByFirebaseUid(firebaseUid: string) {
    return Array.from(this.purchases.values()).filter((p) => p.firebaseUid === firebaseUid);
  }
  async saveAccountLinkToken(input: {
    tokenHash: string;
    orderId: string;
    email: string;
    requestedByUid: string;
    expiresAt: number;
  }) {
    this.linkTokens.set(input.tokenHash, { ...input, used: false });
  }
  async consumeAccountLinkToken(tokenHash: string, requestedByUid: string, nowSecs?: number) {
    const rec = this.linkTokens.get(tokenHash);
    const now = nowSecs ?? Math.floor(Date.now() / 1000);
    if (!rec || rec.used || rec.requestedByUid !== requestedByUid || rec.expiresAt < now) {
      return null;
    }
    rec.used = true;
    return { orderId: rec.orderId, email: rec.email };
  }
  async claimUnownedOrderForUid(orderId: string, firebaseUid: string) {
    const cur = this.purchases.get(orderId);
    if (!cur || cur.firebaseUid || cur.status !== "fulfilled") return false;
    this.purchases.set(orderId, {
      ...cur,
      firebaseUid,
      claimSource: "link_token",
      claimedAt: new Date().toISOString(),
    });
    return true;
  }
  async recordAuditEvent(input: { eventType: string; firebaseUid: string; orderId?: string | null }) {
    this.auditEvents.push(input);
  }
}

async function signPaddleWebhook(secret: string, ts: number, rawBody: string): Promise<string> {
  const h1 = await hmacSha256Hex(secret, `${ts}:${rawBody}`);
  return `ts=${ts};h1=${h1}`;
}

describe("Atmos Peach Paddle Billing & Keygen fulfilment backend", () => {
  const env: PeachEnv = {
    PADDLE_ENVIRONMENT: "sandbox",
    PADDLE_API_KEY: "pdl_sdbx_apikey_test",
    PADDLE_CLIENT_TOKEN: "test_client_token_123",
    PADDLE_WEBHOOK_SECRET: "pdl_ntfset_secret_xyz",
    PADDLE_PRICE_ID_PEACH_1_DEVICE: "pri_peach_1_dev",
    PADDLE_PRICE_ID_PEACH_3_DEVICES: "pri_peach_3_dev",
    PADDLE_PRICE_ID_PEACH_5_DEVICES: "pri_peach_5_dev",
    PUBLIC_SITE_URL: "https://a5mos.vercel.app",
  };

  it("maps all three Paddle Price IDs to the correct tiers and handles missing price config", async () => {
    const cfg = getPublicPeachConfig(env);
    expect(cfg.environment).toBe("sandbox");
    expect(cfg.tiers.map((t) => [t.tier, t.maxDevices, t.priceId, t.configured])).toEqual([
      ["PEACH_1_DEVICE", 1, "pri_peach_1_dev", true],
      ["PEACH_3_DEVICES", 3, "pri_peach_3_dev", true],
      ["PEACH_5_DEVICES", 5, "pri_peach_5_dev", true],
    ]);

    expect(resolveTierFromPaddlePriceId(env, "pri_peach_1_dev")).toBe("PEACH_1_DEVICE");
    expect(resolveTierFromPaddlePriceId(env, "pri_peach_3_dev")).toBe("PEACH_3_DEVICES");
    expect(resolveTierFromPaddlePriceId(env, "pri_peach_5_dev")).toBe("PEACH_5_DEVICES");
    expect(resolveTierFromPaddlePriceId(env, "pri_unknown")).toBeNull();

    const realSandboxEnv: PeachEnv = {
      PADDLE_ENVIRONMENT: "sandbox",
      PADDLE_PRICE_ID_PEACH_1_DEVICE: "pri_01m8v0kpvm78whf0w0e9fskxz5",
      PADDLE_PRICE_ID_PEACH_3_DEVICES: "pri_01m8v0mt43qyweg1hpvbb4e1jq",
      PADDLE_PRICE_ID_PEACH_5_DEVICES: "pri_01m8v0nsw5z7nanzqdza0kyd4j",
    };
    expect(resolveTierFromPaddlePriceId(realSandboxEnv, "pri_01m8v0kpvm78whf0w0e9fskxz5")).toBe(
      "PEACH_1_DEVICE",
    );
    expect(resolveTierFromPaddlePriceId(realSandboxEnv, "pri_01m8v0mt43qyweg1hpvbb4e1jq")).toBe(
      "PEACH_3_DEVICES",
    );
    expect(resolveTierFromPaddlePriceId(realSandboxEnv, "pri_01m8v0nsw5z7nanzqdza0kyd4j")).toBe(
      "PEACH_5_DEVICES",
    );

    const unconfigured = getPublicPeachConfig({});
    expect(unconfigured.environment).toBeNull();
    expect(unconfigured.tiers.every((t) => !t.configured && t.priceId === null)).toBe(true);
    expect(() => resolvePaddleEnvironment({})).toThrow(/PADDLE_ENVIRONMENT/);

    const store = new InMemoryPeachStore();
    const paddle: PaddleGateway = {
      async createTransaction() {
        return { transactionId: "txn_unused" };
      },
    };
    await expect(
      createPeachCheckout({}, store, paddle, {
        email: "buyer@example.com",
        tier: "PEACH_1_DEVICE",
      }),
    ).rejects.toThrow(/not yet set/);

    await expect(
      createPeachCheckout(env, store, paddle, {
        email: "buyer@example.com",
        tier: "PEACH_99_DEVICES",
      }),
    ).rejects.toThrow(/Invalid Atmos Peach tier/);
  });

  it("creates Sandbox checkout, verifies Paddle-Signature + replay, enforces idempotency, and handles retries", async () => {
    const store = new InMemoryPeachStore();
    let txCounter = 0;
    const paddle: PaddleGateway = {
      async createTransaction() {
        txCounter += 1;
        return { transactionId: `txn_sdbx_${txCounter}` };
      },
      async createCustomerPortalSession(customerId) {
        return { url: `https://sandbox-customer-portal.paddle.com/cpl_${customerId}` };
      },
    };

    let issuedCount = 0;
    let shouldFailKeygen = false;
    let shouldFailEmail = false;
    let lastIssuedTier = "";
    const devices: CustomerDevice[] = [
      {
        id: "mach_1",
        name: "Desktop-PC",
        fingerprintShort: "abcd1234ef56",
        platform: "Windows",
        activatedAt: "2026-12-02T00:00:00Z",
      },
    ];
    const keygen: KeygenAdminGateway = {
      async createPerpetualPeachLicense(input) {
        if (shouldFailKeygen) throw new Error("Keygen 503");
        issuedCount += 1;
        lastIssuedTier = `${input.tier}:${input.maxDevices}`;
        return { licenseId: `lic_${issuedCount}`, licenseKey: "PEACH-3DEV-MOCK-0001" };
      },
      async listLicenseDevices(licenseId) {
        return {
          licenseId,
          tier: "PEACH_3_DEVICES",
          licenseKeyMasked: "PEAC-****-0001",
          maxDevices: 3,
          devices: [...devices],
        };
      },
      async deactivateDevice(_licenseId, machineId) {
        const idx = devices.findIndex((d) => d.id === machineId);
        if (idx >= 0) devices.splice(idx, 1);
      },
    };
    const sentEmails: Array<{ to: string; body: string }> = [];
    const mailer: EmailGateway = {
      async sendPeachLicenseEmail(input) {
        if (shouldFailEmail) throw new Error("SMTP timeout");
        sentEmails.push({ to: input.to, body: input.licenseKey });
      },
      async sendManageLinkEmail(input) {
        sentEmails.push({ to: input.to, body: input.manageUrl });
      },
    };

    const checkout = await createPeachCheckout(env, store, paddle, {
      email: "buyer@example.com",
      tier: "PEACH_3_DEVICES",
    });
    expect(checkout.environment).toBe("sandbox");
    expect(checkout.transactionId).toBe("txn_sdbx_1");
    expect(checkout.tier).toBe("PEACH_3_DEVICES");

    const now = 1_700_000_000;
    const completedBody = JSON.stringify({
      event_id: "evt_completed_1",
      event_type: "transaction.completed",
      data: {
        id: "txn_sdbx_1",
        status: "completed",
        currency_code: "USD",
        custom_data: {
          purchase_id: checkout.purchaseId,
          tier: "PEACH_5_DEVICES", // intentionally spoofed in custom_data; Price ID is authoritative
        },
        details: { totals: { total: "1999" } },
        items: [{ price: { id: "pri_peach_3_dev" }, quantity: 1 }],
      },
    });

    // 1. Invalid signature rejected
    const badSig = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: completedBody,
      signatureHeader: `ts=${now};h1=deadbeef`,
      nowSecs: now,
    });
    expect(badSig.status).toBe(401);
    expect(issuedCount).toBe(0);

    // 2. Old timestamp / replay rejected
    const staleSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now - 600, completedBody);
    const staleRes = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: completedBody,
      signatureHeader: staleSig,
      nowSecs: now,
    });
    expect(staleRes.status).toBe(401);
    expect(staleRes.outcome).toBe("timestamp_outside_tolerance");

    // 3. Incomplete transaction does not issue license
    const incompleteBody = JSON.stringify({
      event_id: "evt_incomplete_1",
      event_type: "transaction.completed",
      data: {
        id: "txn_sdbx_1",
        status: "ready",
        items: [{ price: { id: "pri_peach_3_dev" }, quantity: 1 }],
      },
    });
    const incompleteSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, incompleteBody);
    const incRes = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: incompleteBody,
      signatureHeader: incompleteSig,
      nowSecs: now,
    });
    expect(incRes.outcome).toBe("transaction_incomplete");
    expect(issuedCount).toBe(0);

    // 4. Failed transaction does not issue license
    const failedBody = JSON.stringify({
      event_id: "evt_failed_1",
      event_type: "transaction.payment_failed",
      data: { id: "txn_sdbx_1", custom_data: { purchase_id: checkout.purchaseId } },
    });
    const failedSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, failedBody);
    const failedRes = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: failedBody,
      signatureHeader: failedSig,
      nowSecs: now,
    });
    expect(failedRes.outcome).toBe("transaction_not_completed");
    expect(issuedCount).toBe(0);

    // 5. Keygen failure allows safe retry (does not mark fulfilled or record event_id)
    shouldFailKeygen = true;
    const validSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, completedBody);
    await expect(
      handlePaddleWebhook(env, store, keygen, mailer, {
        rawBody: completedBody,
        signatureHeader: validSig,
        nowSecs: now,
      }),
    ).rejects.toThrow(/Keygen 503/);
    expect(issuedCount).toBe(0);
    expect((await store.getPurchase(checkout.purchaseId))?.keygenLicenseId).toBeNull();

    // 6. Retry succeeds even if email fails, and saves keygenLicenseId so duplicate transaction won't double-issue
    shouldFailKeygen = false;
    shouldFailEmail = true;
    const retryRes = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: completedBody,
      signatureHeader: validSig,
      nowSecs: now,
    });
    expect(retryRes).toEqual({ status: 200, outcome: "license_issued" });
    expect(issuedCount).toBe(1);
    expect(lastIssuedTier).toBe("PEACH_3_DEVICES:3");
    expect((await store.getPurchase(checkout.purchaseId))?.deliveryStatus).toBe("failed");

    // 7. Duplicate event ID ignored
    const dupEvt = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: completedBody,
      signatureHeader: validSig,
      nowSecs: now,
    });
    expect(dupEvt.outcome).toBe("duplicate_event_ignored");
    expect(issuedCount).toBe(1);

    // 8. Duplicate transaction with a new event_id does not issue a 2nd license
    const dupTxBody = JSON.stringify({
      ...JSON.parse(completedBody),
      event_id: "evt_completed_retry_2",
    });
    const dupTxSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, dupTxBody);
    const dupTxRes = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: dupTxBody,
      signatureHeader: dupTxSig,
      nowSecs: now,
    });
    expect(dupTxRes.outcome).toBe("license_already_issued");
    expect(issuedCount).toBe(1);

    // 9. Customer device management works
    shouldFailEmail = false;
    await requestManageLink(env, store, mailer, "buyer@example.com");
    const manageUrl = sentEmails[0]!.body;
    const token = new URL(manageUrl).searchParams.get("token")!;
    const session = await resolveManageSession(store, keygen, token);
    expect(session?.license.tier).toBe("PEACH_3_DEVICES");
    expect(session?.license.maxDevices).toBe(3);

    const afterDeactivate = await deactivateCustomerDevice(store, keygen, token, "mach_1");
    expect(afterDeactivate.ok).toBe(true);
    expect(afterDeactivate.license?.devices.length).toBe(0);

    // 10. Customer sync & authenticated Paddle portal session
    const custBody = JSON.stringify({
      event_id: "evt_cust_1",
      event_type: "customer.created",
      data: { id: "ctm_123", email: "buyer@example.com" },
    });
    const custSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, custBody);
    const custRes = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: custBody,
      signatureHeader: custSig,
      nowSecs: now,
    });
    expect(custRes).toEqual({ status: 200, outcome: "customer_synced" });

    await expect(createAuthenticatedPortalSession(store, paddle, "bad-token")).rejects.toThrow(
      /Invalid or expired/,
    );
    const portal = await createAuthenticatedPortalSession(store, paddle, token);
    expect(portal.url).toBe("https://sandbox-customer-portal.paddle.com/cpl_ctm_123");

    // 11. Concurrent duplicate webhook deliveries only issue 1 license
    const c2 = await createPeachCheckout(env, store, paddle, {
      email: "concurrent@example.com",
      tier: "PEACH_1_DEVICE",
    });
    const concurrentBody1 = JSON.stringify({
      event_id: "evt_concurrent_1",
      event_type: "transaction.completed",
      data: {
        id: c2.transactionId,
        status: "completed",
        currency_code: "INR",
        customer_id: "ctm_conc",
        custom_data: { purchase_id: c2.purchaseId, tier: "PEACH_1_DEVICE" },
        details: { totals: { total: "14900" } },
        items: [{ price: { id: "pri_peach_1_dev" }, quantity: 1 }],
      },
    });
    const concurrentBody2 = JSON.stringify({
      ...JSON.parse(concurrentBody1),
      event_id: "evt_concurrent_2",
    });
    const [sig1, sig2] = await Promise.all([
      signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, concurrentBody1),
      signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, concurrentBody2),
    ]);
    const [res1, res2] = await Promise.all([
      handlePaddleWebhook(env, store, keygen, mailer, {
        rawBody: concurrentBody1,
        signatureHeader: sig1,
        nowSecs: now,
      }),
      handlePaddleWebhook(env, store, keygen, mailer, {
        rawBody: concurrentBody2,
        signatureHeader: sig2,
        nowSecs: now,
      }),
    ]);
    expect(issuedCount).toBe(2); // 1 from earlier + 1 from concurrent pair
    expect([res1.status, res2.status].every((s) => s === 200 || s === 409)).toBe(true);
    expect([res1.status, res2.status]).toContain(200);
  });

  it("allows Sandbox fulfillment without email config (deliveryStatus=pending) while keeping Production strict", async () => {
    const store = new InMemoryPeachStore();
    let issuedCount = 0;

    const paddle: PaddleGateway = {
      async createTransaction(input) {
        return { transactionId: `txn_noemail_${input.tier}` };
      },
    };
    const keygen: KeygenAdminGateway = {
      async createPerpetualPeachLicense() {
        issuedCount += 1;
        return { licenseId: `lic_noemail_${issuedCount}`, licenseKey: "PEACH-NOEMAIL-KEY-1234" };
      },
      async listLicenseDevices(licenseId) {
        return {
          licenseId,
          tier: "PEACH_1_DEVICE",
          licenseKeyMasked: "PEACH-****-1234",
          maxDevices: 1,
          devices: [],
        };
      },
      async deactivateDevice() {},
    };

    const checkout = await createPeachCheckout(env, store, paddle, {
      email: "sandbox-noemail@example.com",
      tier: "PEACH_1_DEVICE",
    });

    const now = 1_750_000_000;
    const completedBody = JSON.stringify({
      event_id: "evt_sandbox_noemail_1",
      event_type: "transaction.completed",
      data: {
        id: checkout.transactionId,
        status: "completed",
        currency_code: "INR",
        customer_id: "ctm_noemail",
        custom_data: { purchase_id: checkout.purchaseId, tier: "PEACH_1_DEVICE" },
        details: { totals: { total: "14900" } },
        items: [{ price: { id: "pri_peach_1_dev" }, quantity: 1 }],
      },
    });
    const sig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, completedBody);

    // Production without mailer is strictly rejected (503)
    const prodRes = await handlePaddleWebhook(
      { ...env, PADDLE_ENVIRONMENT: "production" },
      store,
      keygen,
      null,
      { rawBody: completedBody, signatureHeader: sig, nowSecs: now },
    );
    expect(prodRes).toEqual({ status: 503, outcome: "production_email_not_configured" });
    expect(issuedCount).toBe(0);

    // Sandbox without mailer provisions Keygen license and leaves deliveryStatus=pending
    const sandboxRes = await handlePaddleWebhook(env, store, keygen, null, {
      rawBody: completedBody,
      signatureHeader: sig,
      nowSecs: now,
    });
    expect(sandboxRes).toEqual({ status: 200, outcome: "license_issued_email_pending" });
    expect(issuedCount).toBe(1);

    const saved = await store.getPurchase(checkout.purchaseId);
    expect(saved?.status).toBe("fulfilled");
    expect(saved?.keygenLicenseId).toBe("lic_noemail_1");
    expect(saved?.deliveryStatus).toBe("pending");

    // Duplicate webhook in Sandbox no-email mode does not issue another license
    const dupRes = await handlePaddleWebhook(env, store, keygen, null, {
      rawBody: completedBody,
      signatureHeader: sig,
      nowSecs: now,
    });
    expect(dupRes).toEqual({ status: 200, outcome: "duplicate_event_ignored" });
    expect(issuedCount).toBe(1);
  });

  it("parses safe Paddle API errors and marks failed checkout purchases as failed for safe retry", async () => {
    const parsed = parsePaddleApiError(
      400,
      JSON.stringify({
        error: {
          type: "request_error",
          code: "transaction_default_checkout_url_not_set",
          detail: "Default checkout URL has not been set.",
          errors: [{ field: "checkout.url", message: "Required when default checkout URL is unset" }],
        },
        meta: { request_id: "req_abc_123" },
      }),
      "Paddle transaction creation failed",
    );
    expect(parsed).toBeInstanceOf(PaddleApiError);
    expect(parsed.status).toBe(400);
    expect(parsed.code).toBe("transaction_default_checkout_url_not_set");
    expect(parsed.requestId).toBe("req_abc_123");
    expect(parsed.message).toContain("Default checkout URL has not been set.");
    expect(parsed.message).toContain("checkout.url");

    const store = new InMemoryPeachStore();
    let shouldFail = true;
    const paddle: PaddleGateway = {
      async createTransaction() {
        if (shouldFail) throw parsed;
        return { transactionId: "txn_retry_ok" };
      },
    };

    await expect(
      createPeachCheckout(env, store, paddle, {
        email: "retry@example.com",
        tier: "PEACH_1_DEVICE",
      }),
    ).rejects.toThrow(/transaction_default_checkout_url_not_set/);

    const failedRecords = Array.from(store.purchases.values());
    expect(failedRecords).toHaveLength(1);
    expect(failedRecords[0]!.status).toBe("failed");

    shouldFail = false;
    const retry = await createPeachCheckout(env, store, paddle, {
      email: "retry@example.com",
      tier: "PEACH_1_DEVICE",
    });
    expect(retry.transactionId).toBe("txn_retry_ok");
    expect((await store.getPurchase(retry.purchaseId))?.status).toBe("pending");
  });

  it("blocks production checkout in public config when transactional email delivery is unconfigured", () => {
    const prodWithoutEmail = getPublicPeachConfig({
      PADDLE_ENVIRONMENT: "production",
      PADDLE_CLIENT_TOKEN: "live_client_token_123",
      PADDLE_PRICE_ID_PEACH_1_DEVICE: "pri_live_1",
      PADDLE_PRICE_ID_PEACH_3_DEVICES: "pri_live_3",
      PADDLE_PRICE_ID_PEACH_5_DEVICES: "pri_live_5",
    });
    expect(prodWithoutEmail.environment).toBe("production");
    expect(prodWithoutEmail.deliveryConfigured).toBe(false);
    expect(prodWithoutEmail.checkoutEnabled).toBe(false);
    expect(prodWithoutEmail.tiers.every((t) => !t.configured)).toBe(true);

    const prodWithEmail = getPublicPeachConfig({
      PADDLE_ENVIRONMENT: "production",
      PADDLE_CLIENT_TOKEN: "live_client_token_123",
      PADDLE_PRICE_ID_PEACH_1_DEVICE: "pri_live_1",
      PADDLE_PRICE_ID_PEACH_3_DEVICES: "pri_live_3",
      PADDLE_PRICE_ID_PEACH_5_DEVICES: "pri_live_5",
      SENDGRID_API_KEY: "SG.live_123",
      EMAIL_FROM: "studioa5mos@gmail.com",
      EMAIL_FROM_NAME: "A5mos Studio",
      EMAIL_REPLY_TO: "studioa5mos@gmail.com",
    });
    expect(prodWithEmail.deliveryConfigured).toBe(true);
    expect(prodWithEmail.checkoutEnabled).toBe(true);
    expect(prodWithEmail.tiers.every((t) => t.configured)).toBe(true);
  });

  it("integrates @sendgrid/mail with HTML+text templates, missing config checks, failure safety, and duplicate webhook protection", async () => {
    expect(createSendGridGatewayFromEnv({})).toBeNull();
    expect(() => new SendGridEmailGateway("", "studioa5mos@gmail.com")).toThrow(/SENDGRID_API_KEY/);
    expect(() => new SendGridEmailGateway("SG.test_key", "")).toThrow(/EMAIL_FROM/);

    const sendSpy = vi.spyOn(sgMail, "send").mockResolvedValue([
      { statusCode: 202, headers: { "x-message-id": "sg_msg_sdk_001" }, body: {} } as never,
      {},
    ]);

    try {
      const gateway = createSendGridGatewayFromEnv({
        SENDGRID_API_KEY: "SG.secret_sdk_key_value",
        EMAIL_FROM: "studioa5mos@gmail.com",
        EMAIL_FROM_NAME: "A5mos Studio",
      });
      expect(gateway).not.toBeNull();
      expect(gateway?.replyToEmail).toBe("studioa5mos@gmail.com");

      await gateway!.sendPeachLicenseEmail({
        to: "controlled-test@a5mos.example",
        tier: "PEACH_3_DEVICES",
        maxDevices: 3,
        licenseKey: "PEACH-SDK-TEST-KEY",
        purchaseId: "peach_3d_sdk_1",
      });
      await gateway!.sendManageLinkEmail({
        to: "controlled-test@a5mos.example",
        manageUrl: "https://a5mos.vercel.app/manage?token=tok_abc",
      });
      await gateway!.sendFulfillmentFailureEmail({
        to: "controlled-test@a5mos.example",
        tier: "PEACH_1_DEVICE",
        purchaseId: "peach_1d_fail_1",
        reason: "Payment declined",
      });

      expect(sendSpy).toHaveBeenCalledTimes(3);
      const firstCall = sendSpy.mock.calls[0]![0] as unknown as Record<string, unknown>;
      expect(firstCall.from).toEqual({ email: "studioa5mos@gmail.com", name: "A5mos Studio" });
      expect(firstCall.replyTo).toBe("studioa5mos@gmail.com");
      expect(String(firstCall.text)).toContain("PEACH-SDK-TEST-KEY");
      expect(String(firstCall.html)).toContain("A5mos Studio");
      expect(String(firstCall.html)).toContain("PEACH-SDK-TEST-KEY");

      // SendGrid API rejection must fail safely without leaking API key or license key
      sendSpy.mockResolvedValueOnce([
        { statusCode: 401, headers: {}, body: {} } as never,
        {},
      ]);
      let errMsg = "";
      try {
        await gateway!.sendPeachLicenseEmail({
          to: "controlled-test@a5mos.example",
          tier: "PEACH_1_DEVICE",
          maxDevices: 1,
          licenseKey: "PEACH-SECRET-DO-NOT-LEAK",
          purchaseId: "peach_1d_err",
        });
      } catch (err) {
        errMsg = err instanceof Error ? err.message : String(err);
      }
      expect(errMsg).toContain("401");
      expect(errMsg).not.toContain("SG.secret_sdk_key_value");
      expect(errMsg).not.toContain("PEACH-SECRET-DO-NOT-LEAK");
    } finally {
      sendSpy.mockRestore();
    }

    // End-to-end Sandbox webhook + duplicate retry + failed payment notice
    const now = Math.floor(Date.now() / 1000);
    const store = new InMemoryPeachStore();
    let issuedCount = 0;
    let emailSentCount = 0;
    let failureNoticeCount = 0;

    const checkout = await createPeachCheckout(
      env,
      store,
      { async createTransaction() { return { transactionId: "txn_sg_e2e" }; } },
      { email: "buyer@a5mos.example", tier: "PEACH_1_DEVICE" },
    );

    const keygen: KeygenAdminGateway = {
      async createPerpetualPeachLicense() {
        issuedCount += 1;
        return { licenseId: "lic_sg_e2e", licenseKey: "PEACH-E2E-KEY" };
      },
      async listLicenseDevices(licenseId) {
        return { licenseId, tier: "PEACH_1_DEVICE", licenseKeyMasked: "****", maxDevices: 1, devices: [] };
      },
      async deactivateDevice() {},
    };
    const mailer: EmailGateway = {
      async sendPeachLicenseEmail() {
        emailSentCount += 1;
      },
      async sendManageLinkEmail() {},
      async sendFulfillmentFailureEmail() {
        failureNoticeCount += 1;
      },
    };

    const body = JSON.stringify({
      event_id: "evt_sg_done_1",
      event_type: "transaction.completed",
      data: {
        id: "txn_sg_e2e",
        status: "completed",
        custom_data: { purchase_id: checkout.purchaseId },
        items: [{ price: { id: "pri_peach_1_dev" }, quantity: 1 }],
      },
    });
    const sig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, body);
    const ok = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: body,
      signatureHeader: sig,
      nowSecs: now,
    });
    expect(ok).toEqual({ status: 200, outcome: "license_issued" });
    expect((await store.getPurchase(checkout.purchaseId))?.deliveryStatus).toBe("accepted");
    expect(issuedCount).toBe(1);
    expect(emailSentCount).toBe(1);

    // Retry with a different event_id must NOT generate a second license or second email
    const retryBody = JSON.stringify({
      event_id: "evt_sg_done_2",
      event_type: "transaction.completed",
      data: {
        id: "txn_sg_e2e",
        status: "completed",
        custom_data: { purchase_id: checkout.purchaseId },
        items: [{ price: { id: "pri_peach_1_dev" }, quantity: 1 }],
      },
    });
    const retrySig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, retryBody);
    const dup = await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: retryBody,
      signatureHeader: retrySig,
      nowSecs: now,
    });
    expect(dup).toEqual({ status: 200, outcome: "license_already_issued" });
    expect(issuedCount).toBe(1);
    expect(emailSentCount).toBe(1);

    // Failed transaction never issues a license and sends failure notice
    const failCheckout = await createPeachCheckout(
      env,
      store,
      { async createTransaction() { return { transactionId: "txn_sg_fail" }; } },
      { email: "fail@a5mos.example", tier: "PEACH_1_DEVICE" },
    );
    const failBody = JSON.stringify({
      event_id: "evt_sg_fail_1",
      event_type: "transaction.payment_failed",
      data: { id: "txn_sg_fail", custom_data: { purchase_id: failCheckout.purchaseId } },
    });
    const failSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, failBody);
    await handlePaddleWebhook(env, store, keygen, mailer, {
      rawBody: failBody,
      signatureHeader: failSig,
      nowSecs: now,
    });
    expect(issuedCount).toBe(1);
    expect(failureNoticeCount).toBe(1);

    // SendGrid Event Webhook ECDSA P-256 verification, replay window, custom_args, raw body, & monotonicity
    expect(
      await readStrictRawBody({ headers: {}, body: { parsed: "not-raw" } }),
    ).toBeNull();
    expect(
      await readStrictRawBody({ headers: {}, body: '{"ok":true}' }),
    ).toBe('{"ok":true}');

    const encodeDerInt = (raw32: Uint8Array): number[] => {
      let i = 0;
      while (i < raw32.length - 1 && raw32[i] === 0) i++;
      const trimmed = raw32.subarray(i);
      const needsPad = (trimmed[0]! & 0x80) !== 0;
      return [0x02, trimmed.length + (needsPad ? 1 : 0), ...(needsPad ? [0x00] : []), ...trimmed];
    };
    const p1363ToDer = (sigBuf: ArrayBuffer): string => {
      const p1363 = new Uint8Array(sigBuf);
      const rDer = encodeDerInt(p1363.subarray(0, 32));
      const sDer = encodeDerInt(p1363.subarray(32, 64));
      const der = new Uint8Array([0x30, rDer.length + sDer.length, ...rDer, ...sDer]);
      return btoa(String.fromCharCode(...der));
    };

    const kp = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    );
    const spki = await crypto.subtle.exportKey("spki", kp.publicKey);
    const pubB64 = btoa(String.fromCharCode(...new Uint8Array(spki)));
    const tsNum = 1796660000;
    const ts = String(tsNum);
    const evBody = JSON.stringify([
      { event: "delivered", custom_args: { purchaseId: checkout.purchaseId }, sg_event_id: "sg_evt_unique_1" },
    ]);
    const evSigBuf = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      kp.privateKey,
      new TextEncoder().encode(`${ts}${evBody}`),
    );
    const evSigB64 = p1363ToDer(evSigBuf);

    // Empty raw body rejected
    expect(
      await handleSendGridEventWebhook(
        { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
        store,
        { rawBody: "", signatureHeader: evSigB64, timestampHeader: ts, nowSecs: tsNum },
      ),
    ).toEqual({ status: 400, processed: 0 });

    // Invalid signature rejected
    expect(
      await handleSendGridEventWebhook(
        { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
        store,
        { rawBody: evBody, signatureHeader: "bad-sig", timestampHeader: ts, nowSecs: tsNum },
      ),
    ).toEqual({ status: 401, processed: 0 });

    // Stale (>300s) and future (>60s) replayed timestamps rejected
    expect(
      await handleSendGridEventWebhook(
        { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
        store,
        { rawBody: evBody, signatureHeader: evSigB64, timestampHeader: ts, nowSecs: tsNum + 301 },
      ),
    ).toEqual({ status: 401, processed: 0 });
    expect(
      await handleSendGridEventWebhook(
        { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
        store,
        { rawBody: evBody, signatureHeader: evSigB64, timestampHeader: ts, nowSecs: tsNum - 61 },
      ),
    ).toEqual({ status: 401, processed: 0 });

    const sgRes = await handleSendGridEventWebhook(
      { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
      store,
      { rawBody: evBody, signatureHeader: evSigB64, timestampHeader: ts, nowSecs: tsNum },
    );
    expect(sgRes).toEqual({ status: 200, processed: 1 });
    expect((await store.getPurchase(checkout.purchaseId))?.deliveryStatus).toBe("delivered");

    // Duplicate sg_event_id is idempotent
    const sgDup = await handleSendGridEventWebhook(
      { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
      store,
      { rawBody: evBody, signatureHeader: evSigB64, timestampHeader: ts, nowSecs: tsNum },
    );
    expect(sgDup).toEqual({ status: 200, processed: 0 });

    // Out-of-order deferred/bounce cannot overwrite terminal 'delivered' status
    const staleBody = JSON.stringify([
      { event: "deferred", custom_args: { purchaseId: checkout.purchaseId }, sg_event_id: "sg_evt_stale_1" },
      { event: "bounce", custom_args: { purchaseId: checkout.purchaseId }, sg_event_id: "sg_evt_stale_2" },
    ]);
    const staleSigBuf = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      kp.privateKey,
      new TextEncoder().encode(`${ts}${staleBody}`),
    );
    const staleSigB64 = p1363ToDer(staleSigBuf);
    await handleSendGridEventWebhook(
      { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
      store,
      { rawBody: staleBody, signatureHeader: staleSigB64, timestampHeader: ts, nowSecs: tsNum },
    );
    expect((await store.getPurchase(checkout.purchaseId))?.deliveryStatus).toBe("delivered");
  });

  it("verifies SendGrid ASN.1 DER ECDSA signatures and rejects malformed DER inputs", async () => {
    // 1. Regression test with a known ECDSA P-256 test keypair (PEM) and Node-generated ASN.1 DER signature
    const knownPublicKeyPem = [
      "-----BEGIN PUBLIC KEY-----",
      "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEXu/ROdgszGRYyU6ABw0Kjb+5tqu8",
      "/TBd7cYF+Qw/+ZwYRt/dM/HFq4rJq3wwNMJ034bpNozmnarzFQJI3fUDCA==",
      "-----END PUBLIC KEY-----",
    ].join("\n");
    const knownTs = "1796660000";
    const knownBody = '[{"event":"delivered","custom_args":{"purchaseId":"peach_reg_1"},"sg_event_id":"sg_reg_1"}]';
    const knownDerSigB64 =
      "MEUCIQDqxmm+fio/UwhAtpeUJrM7ySifwN1IPl1DzATSW+J1pQIgSI1wYgEUfWkFHcZ/f/6uuCjIYiO7isqGaJYm3hsyNpg=";

    expect(
      await verifySendGridEventSignature({
        publicKeyPemOrBase64: knownPublicKeyPem,
        rawBody: knownBody,
        signatureBase64: knownDerSigB64,
        timestamp: knownTs,
        nowSecs: 1796660010,
      }),
    ).toBe(true);

    // Invalid signature / tampered body / expired timestamp rejected
    expect(
      await verifySendGridEventSignature({
        publicKeyPemOrBase64: knownPublicKeyPem,
        rawBody: `${knownBody} `,
        signatureBase64: knownDerSigB64,
        timestamp: knownTs,
        nowSecs: 1796660010,
      }),
    ).toBe(false);
    expect(
      await verifySendGridEventSignature({
        publicKeyPemOrBase64: knownPublicKeyPem,
        rawBody: knownBody,
        signatureBase64: knownDerSigB64,
        timestamp: knownTs,
        nowSecs: 1796660301,
      }),
    ).toBe(false);

    // Raw 64-byte P1363 (non-DER) signature must be rejected
    const p1363Bytes = derEcdsaToP1363(
      Uint8Array.from(atob(knownDerSigB64), (c) => c.charCodeAt(0)),
    )!;
    expect(p1363Bytes).toBeInstanceOf(Uint8Array);
    expect(p1363Bytes.length).toBe(64);
    expect(
      await verifySendGridEventSignature({
        publicKeyPemOrBase64: knownPublicKeyPem,
        rawBody: knownBody,
        signatureBase64: btoa(String.fromCharCode(...p1363Bytes)),
        timestamp: knownTs,
        nowSecs: 1796660010,
      }),
    ).toBe(false);

    // 2. Valid DER conversion: leading 0x00 sign padding + short (<32 byte) integer left-padding
    const rPadded = [0x00, 0x80, ...new Array(31).fill(0x11)]; // 33 bytes -> 32 bytes (0x80, 0x11...)
    const sShort = [0x22, 0x33]; // 2 bytes -> 30 leading zeros + [0x22, 0x33]
    const validDer = new Uint8Array([
      0x30,
      2 + rPadded.length + 2 + sShort.length,
      0x02,
      rPadded.length,
      ...rPadded,
      0x02,
      sShort.length,
      ...sShort,
    ]);
    const converted = derEcdsaToP1363(validDer);
    expect(converted).not.toBeNull();
    expect(converted!.length).toBe(64);
    expect(converted![0]).toBe(0x80);
    expect(converted![1]).toBe(0x11);
    expect(converted![32]).toBe(0x00);
    expect(converted![62]).toBe(0x22);
    expect(converted![63]).toBe(0x33);

    // 3. Reject malformed DER, invalid sequence lengths, negative integers, oversized integers, trailing bytes
    expect(derEcdsaToP1363(new Uint8Array([0x31, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01]))).toBeNull(); // wrong outer tag
    expect(derEcdsaToP1363(new Uint8Array([0x30, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01, 0x00]))).toBeNull(); // trailing byte
    expect(derEcdsaToP1363(new Uint8Array([0x30, 0x08, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01]))).toBeNull(); // invalid sequence length
    expect(derEcdsaToP1363(new Uint8Array([0x30, 0x06, 0x02, 0x01, 0x80, 0x02, 0x01, 0x01]))).toBeNull(); // negative r
    expect(derEcdsaToP1363(new Uint8Array([0x30, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0xff]))).toBeNull(); // negative s
    expect(derEcdsaToP1363(new Uint8Array([0x30, 0x07, 0x02, 0x02, 0x00, 0x7f, 0x02, 0x01, 0x01]))).toBeNull(); // non-minimal leading zero
    const oversized33 = new Array(33).fill(0x01);
    expect(
      derEcdsaToP1363(
        new Uint8Array([0x30, 2 + 33 + 3, 0x02, 33, ...oversized33, 0x02, 0x01, 0x01]),
      ),
    ).toBeNull(); // oversized 33-byte integer
  });

  it("sends safe Peach test emails without fulfillment and isolates test webhook events from real orders", async () => {
    const store = new InMemoryPeachStore();
    const sendSpy = vi.spyOn(sgMail, "send").mockResolvedValue([
      { statusCode: 202, headers: { "x-message-id": "sg_test_msg_001" }, body: "" } as never,
      {},
    ]);
    try {
      const env: PeachEnv = {
        SENDGRID_API_KEY: "SG.test-key",
        EMAIL_FROM: "studioa5mos@gmail.com",
        EMAIL_FROM_NAME: "A5mos Studio",
        EMAIL_REPLY_TO: "studioa5mos@gmail.com",
      };
      const gateway = createSendGridGatewayFromEnv(env)!;

      // 1. Missing SendGrid config handled safely
      expect(await sendSafeTestPeachLicenseEmail({}, gateway, { to: "qa@example.com" })).toEqual({
        ok: false,
        error: "SendGrid email delivery is not configured.",
      });
      expect(sendSpy).not.toHaveBeenCalled();

      // 2. Invalid, bulk, and header-injection emails rejected
      for (const bad of ["", "not-an-email", "a@b.com, c@d.com", "a@b.com; c@d.com", "a@b.com\nBcc: x@y.com"]) {
        const res = await sendSafeTestPeachLicenseEmail(env, gateway, { to: bad });
        expect(res.ok).toBe(false);
      }
      expect(sendSpy).not.toHaveBeenCalled();

      // 3. Valid test email uses real template with dummy license & test_peach_ prefix
      const sent = await sendSafeTestPeachLicenseEmail(env, gateway, { to: "QA@Example.com" });
      expect(sent.ok).toBe(true);
      if (sent.ok) {
        expect(sent.statusCode).toBe(202);
        expect(sent.messageId).toBe("sg_test_msg_001");
        expect(sent.testId).toMatch(/^test_peach_[0-9a-f]{12}$/);

        expect(sendSpy).toHaveBeenCalledTimes(1);
        const mailArg = sendSpy.mock.calls[0]![0] as {
          to: string;
          subject: string;
          text: string;
          html: string;
          customArgs?: Record<string, string>;
        };
        expect(mailArg.to).toBe("qa@example.com");
        expect(mailArg.subject).toBe("[TEST] Your Atmos Peach — 1 Device License Key");
        expect(mailArg.text).toContain("ATMOS-TEST-NOT-A-REAL-LICENSE");
        expect(mailArg.text).toContain("TEST EMAIL");
        expect(mailArg.html).toContain("ATMOS-TEST-NOT-A-REAL-LICENSE");
        expect(mailArg.customArgs).toEqual({
          purchaseId: sent.testId,
          testId: sent.testId,
          testMode: "true",
          tier: "PEACH_1_DEVICE",
        });

        // 4. Seed a real purchase record to prove test webhook events cannot touch real orders
        await store.createPurchase({
          purchaseId: "peach_real_1",
          email: "real@example.com",
          product: "atmos-peach",
          tier: "PEACH_1_DEVICE",
          maxDevices: 1,
          paddleTransactionId: "txn_real_1",
          paddlePriceId: "pri_real_1",
          currency: "INR",
          amount: "14900",
          status: "fulfilled",
          keygenLicenseId: "lic_real_1",
          deliveryStatus: "accepted",
        });

        const kp = await crypto.subtle.generateKey(
          { name: "ECDSA", namedCurve: "P-256" },
          true,
          ["sign", "verify"],
        );
        const spki = await crypto.subtle.exportKey("spki", kp.publicKey);
        const pubB64 = btoa(String.fromCharCode(...new Uint8Array(spki)));
        const tsNum = 1796660000;
        const ts = String(tsNum);
        const testEventsBody = JSON.stringify([
          {
            event: "delivered",
            custom_args: { purchaseId: sent.testId, testId: sent.testId, testMode: "true" },
            sg_event_id: "sg_test_evt_1",
          },
          {
            // Even if purchaseId collides with a real order, testMode="true" must never update peach_orders
            event: "bounce",
            custom_args: { purchaseId: "peach_real_1", testId: sent.testId, testMode: "true" },
            sg_event_id: "sg_test_evt_2",
          },
        ]);

        const sigBuf = await crypto.subtle.sign(
          { name: "ECDSA", hash: "SHA-256" },
          kp.privateKey,
          new TextEncoder().encode(`${ts}${testEventsBody}`),
        );
        const p1363 = new Uint8Array(sigBuf);
        const encInt = (raw32: Uint8Array) => {
          let i = 0;
          while (i < raw32.length - 1 && raw32[i] === 0) i++;
          const t = raw32.subarray(i);
          const pad = (t[0]! & 0x80) !== 0;
          return [0x02, t.length + (pad ? 1 : 0), ...(pad ? [0x00] : []), ...t];
        };
        const rD = encInt(p1363.subarray(0, 32));
        const sD = encInt(p1363.subarray(32, 64));
        const derB64 = btoa(String.fromCharCode(0x30, rD.length + sD.length, ...rD, ...sD));

        // Invalid signature still rejected
        expect(
          await handleSendGridEventWebhook(
            { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
            store,
            { rawBody: testEventsBody, signatureHeader: "invalid", timestampHeader: ts, nowSecs: tsNum },
          ),
        ).toEqual({ status: 401, processed: 0 });

        // Valid signature records test events in webhook_events and leaves real purchase untouched
        const whRes = await handleSendGridEventWebhook(
          { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
          store,
          { rawBody: testEventsBody, signatureHeader: derB64, timestampHeader: ts, nowSecs: tsNum },
        );
        expect(whRes).toEqual({ status: 200, processed: 2 });
        expect(await store.hasWebhookEvent("sg:sg_test_evt_1")).toBe(true);
        expect(await store.hasWebhookEvent("sg:sg_test_evt_2")).toBe(true);
        expect((await store.getPurchase("peach_real_1"))?.deliveryStatus).toBe("accepted");
      }
    } finally {
      sendSpy.mockRestore();
    }
  });

  it("enforces sliding-window rate limits per IP and bucket", () => {
    const req = { headers: { "x-forwarded-for": "203.0.113.42, 10.0.0.1" } };
    let statusCode = 0;
    let bodyObj: unknown = null;
    const headers: Record<string, string> = {};
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        bodyObj = body;
      },
      setHeader(name: string, val: string) {
        headers[name] = val;
      },
    };
    const now = 1_700_000_000_000;
    expect(checkRateLimit(req, res, { bucket: "test-rl", limit: 2, windowMs: 60_000, nowMs: now })).toBe(true);
    expect(checkRateLimit(req, res, { bucket: "test-rl", limit: 2, windowMs: 60_000, nowMs: now })).toBe(true);
    expect(checkRateLimit(req, res, { bucket: "test-rl", limit: 2, windowMs: 60_000, nowMs: now })).toBe(false);
    expect(statusCode).toBe(429);
    expect(headers["Retry-After"]).toBe("60");
    expect(bodyObj).toEqual({ error: "Too many requests. Please try again shortly." });
    // Separate IP is unaffected
    expect(
      checkRateLimit({ headers: { "x-forwarded-for": "203.0.113.99" } }, res, {
        bucket: "test-rl",
        limit: 2,
        windowMs: 60_000,
        nowMs: now,
      }),
    ).toBe(true);
  });

  it("enforces Firebase verification, account ownership, cross-account isolation, and safe order linking", async () => {
    const store = new InMemoryPeachStore();
    const userA: VerifiedFirebaseUser = {
      uid: "fb_uid_a",
      email: "owner@example.com",
      emailVerified: true,
      displayName: "Owner A",
      provider: "google.com",
      createdAt: "2026-12-08T00:00:00Z",
    };
    const userB: VerifiedFirebaseUser = {
      uid: "fb_uid_b",
      email: "other@example.com",
      emailVerified: true,
      displayName: "Other B",
      provider: "password",
      createdAt: "2026-12-08T00:00:00Z",
    };
    const unverifiedUser: VerifiedFirebaseUser = {
      ...userA,
      emailVerified: false,
    };

    const verifier = {
      async verifyIdToken(tok: string) {
        if (tok === "tok_a") return userA;
        if (tok === "tok_b") return userB;
        if (tok === "tok_unverified") return unverifiedUser;
        return null;
      },
    };

    // 1. Unauthorized / expired / unverified checks
    expect((await requireVerifiedFirebaseUser(verifier, null)).ok).toBe(false);
    expect(await requireVerifiedFirebaseUser(verifier, "expired-tok")).toEqual({
      ok: false,
      status: 401,
      error: "Invalid or expired authentication session.",
    });
    expect(await requireVerifiedFirebaseUser(verifier, "tok_unverified")).toEqual({
      ok: false,
      status: 403,
      error: "Please verify your email address before accessing Atmos Peach licensing.",
    });
    expect((await requireVerifiedFirebaseUser(verifier, "tok_a")).ok).toBe(true);

    // 2. Authenticated checkout associates purchase with Firebase UID
    const checkout = await createPeachCheckout(
      env,
      store,
      { async createTransaction() { return { transactionId: "txn_fb_1" }; } },
      { email: userA.email, tier: "PEACH_3_DEVICES", firebaseUid: userA.uid },
    );
    expect((await store.getPurchase(checkout.purchaseId))?.firebaseUid).toBe(userA.uid);

    const deactivated: string[] = [];
    const keygen: KeygenAdminGateway = {
      async createPerpetualPeachLicense() {
        return { licenseId: "lic_fb_1", licenseKey: "PEACH-FB-KEY-9999" };
      },
      async getLicenseById() {
        return { licenseId: "lic_fb_1", licenseKey: "PEACH-FB-KEY-9999" };
      },
      async listLicenseDevices() {
        return {
          licenseId: "lic_fb_1",
          tier: "PEACH_3_DEVICES",
          licenseKeyMasked: "PEACH-****",
          maxDevices: 3,
          devices: [{ id: "m_1", name: "WinPC", fingerprintShort: "abc123", platform: "Windows", activatedAt: "" }],
        };
      },
      async deactivateDevice(_licId, machineId) {
        deactivated.push(machineId);
      },
    };
    const sentLinkUrls: string[] = [];
    const mailer: EmailGateway = {
      async sendPeachLicenseEmail() {},
      async sendManageLinkEmail() {},
      async sendAccountLinkEmail(input) {
        sentLinkUrls.push(input.linkUrl);
      },
    };

    const now = Math.floor(Date.now() / 1000);
    const webhookBody = JSON.stringify({
      event_id: "evt_fb_1",
      event_type: "transaction.completed",
      data: {
        id: "txn_fb_1",
        status: "completed",
        customer_id: "ctm_fb_1",
        custom_data: { purchase_id: checkout.purchaseId },
        items: [{ price: { id: "pri_peach_3_dev" }, quantity: 1 }],
      },
    });
    const sig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, webhookBody);
    expect(await handlePaddleWebhook(env, store, keygen, mailer, { rawBody: webhookBody, signatureHeader: sig, nowSecs: now })).toEqual({
      status: 200,
      outcome: "license_issued",
    });

    // 3. Summary masks license key, recovery reveals key to owner only, cross-account blocked (403)
    const summaryA = await getAccountSummary(store, keygen, userA);
    expect(summaryA.activeLicense?.licenseKeyMasked).toBe("PEACH-****");
    expect(summaryA.purchases.length).toBe(1);

    expect(await recoverAccountLicense(store, keygen, userB, checkout.purchaseId)).toEqual({
      ok: false,
      status: 403,
      error: "You are not authorized to access this license.",
    });
    expect(await deactivateAccountDevice(store, keygen, userB, checkout.purchaseId, "m_1")).toEqual({
      ok: false,
      status: 403,
      error: "You are not authorized to manage this order.",
    });

    const recovered = await recoverAccountLicense(store, keygen, userA, checkout.purchaseId);
    expect(recovered).toEqual({
      ok: true,
      orderId: checkout.purchaseId,
      licenseKey: "PEACH-FB-KEY-9999",
      tier: "PEACH_3_DEVICES",
      maxDevices: 3,
    });
    const deactRes = await deactivateAccountDevice(store, keygen, userA, checkout.purchaseId, "m_1");
    expect(deactRes.ok).toBe(true);
    expect(deactivated).toEqual(["m_1"]);

    // 4. Existing purchaser safe account-linking challenge
    await store.createPurchase({
      purchaseId: "peach_legacy_1",
      paddleTransactionId: "txn_legacy_1",
      paddleCustomerId: null,
      paddlePriceId: "pri_peach_1_dev",
      amount: "14900",
      currency: "INR",
      product: "atmos-peach",
      tier: "PEACH_1_DEVICE",
      maxDevices: 1,
      email: "owner@example.com",
      status: "fulfilled",
      keygenLicenseId: "lic_legacy_1",
      deliveryStatus: "delivered",
    });

    // Wrong email cannot request link (403)
    expect(await requestAccountOrderLink(env, store, mailer, userB, "peach_legacy_1")).toEqual({
      ok: false,
      status: 403,
      error: "This order belongs to a different email address than your signed-in account.",
    });

    // Matching email sends verification challenge link
    expect(await requestAccountOrderLink(env, store, mailer, userA, "peach_legacy_1")).toEqual({ ok: true });
    const token = new URL(sentLinkUrls[0]!).searchParams.get("token") ?? new URL(sentLinkUrls[0]!).searchParams.get("linkToken")!;
    expect(token).toBeTruthy();

    // Another UID cannot consume userA's link token
    expect(await confirmAccountOrderLink(store, userB, token)).toEqual({
      ok: false,
      status: 401,
      error: "Invalid, expired, or already-used account link token.",
    });

    // Owner confirms link token -> order claimed once, cannot be claimed again
    expect(await confirmAccountOrderLink(store, userA, token)).toEqual({
      ok: true,
      orderId: "peach_legacy_1",
    });
    expect((await store.getPurchase("peach_legacy_1"))?.firebaseUid).toBe(userA.uid);
    expect(await requestAccountOrderLink(env, store, mailer, userA, "peach_legacy_1")).toEqual({
      ok: false,
      status: 409,
      error: "This order is already linked to an Atmos Account.",
    });
  });
});
