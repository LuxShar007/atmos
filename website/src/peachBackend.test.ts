import { describe, expect, it } from "vitest";
import {
  createAuthenticatedPortalSession,
  createPeachCheckout,
  deactivateCustomerDevice,
  getPublicPeachConfig,
  handlePaddleWebhook,
  handleSendGridEventWebhook,
  hmacSha256Hex,
  PaddleApiError,
  requestManageLink,
  resolveManageSession,
  resolvePaddleEnvironment,
  resolveTierFromPaddlePriceId,
  type CustomerDevice,
  type EmailGateway,
  type KeygenAdminGateway,
  type PaddleGateway,
  type PeachEnv,
  type PeachPurchaseRecord,
  type PeachStore,
} from "../api/_lib/peachBackend";
import { parsePaddleApiError, SendGridEmailGateway } from "../api/_lib/vercelAdapters";

class InMemoryPeachStore implements PeachStore {
  purchases = new Map<string, PeachPurchaseRecord>();
  customers = new Map<string, string>();
  events = new Set<string>();
  tokens = new Map<string, { email: string; expiresAt: number }>();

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
      SENDGRID_FROM_EMAIL: "licenses@a5mos.example",
      SENDGRID_FROM_NAME: "Atmos",
    });
    expect(prodWithEmail.deliveryConfigured).toBe(true);
    expect(prodWithEmail.checkoutEnabled).toBe(true);
    expect(prodWithEmail.tiers.every((t) => t.configured)).toBe(true);
  });

  it("completes full Sandbox E2E flow across 1, 3, and 5 device tiers, concurrent webhooks, failed transactions, and email/DB failures", async () => {
    const now = Math.floor(Date.now() / 1000);
    const tierCases: Array<{
      tier: "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";
      priceId: string;
      maxDevices: number;
    }> = [
      { tier: "PEACH_1_DEVICE", priceId: "pri_peach_1_dev", maxDevices: 1 },
      { tier: "PEACH_3_DEVICES", priceId: "pri_peach_3_dev", maxDevices: 3 },
      { tier: "PEACH_5_DEVICES", priceId: "pri_peach_5_dev", maxDevices: 5 },
    ];

    for (const tc of tierCases) {
      const store = new InMemoryPeachStore();
      const sentEmails: Array<{ to: string; licenseKey: string; tier: string }> = [];
      const manageLinks: Array<{ to: string; manageUrl: string }> = [];
      let portalCustomerSeen: string | null = null;
      let devices: CustomerDevice[] = [
        {
          id: `mach_${tc.maxDevices}_1`,
          name: "DESKTOP-WIN11",
          fingerprintShort: "abc123def456",
          platform: "Windows",
          activatedAt: "2026-12-08T00:00:00Z",
        },
      ];
      let issuedCount = 0;

      const paddle: PaddleGateway = {
        async createTransaction() {
          return { transactionId: `txn_${tc.tier}` };
        },
        async createCustomerPortalSession(customerId: string) {
          portalCustomerSeen = customerId;
          return { url: `https://sandbox-customer-portal.paddle.com/${customerId}` };
        },
      };

      const keygen: KeygenAdminGateway = {
        async createPerpetualPeachLicense(input) {
          issuedCount += 1;
          expect(input.maxDevices).toBe(tc.maxDevices);
          return {
            licenseId: `lic_${tc.tier}`,
            licenseKey: `PEACH-${tc.maxDevices}D-KEY-XYZ`,
          };
        },
        async listLicenseDevices(licenseId) {
          return {
            licenseId,
            tier: tc.tier,
            licenseKeyMasked: "PEACH-****",
            maxDevices: tc.maxDevices,
            devices,
          };
        },
        async deactivateDevice(_licenseId, machineId) {
          devices = devices.filter((d) => d.id !== machineId);
        },
      };

      const mailer: EmailGateway = {
        async sendPeachLicenseEmail(input) {
          sentEmails.push({ to: input.to, licenseKey: input.licenseKey, tier: input.tier });
        },
        async sendManageLinkEmail(input) {
          manageLinks.push(input);
        },
      };

      const checkout = await createPeachCheckout(env, store, paddle, {
        email: `buyer_${tc.maxDevices}@example.com`,
        tier: tc.tier,
      });
      expect(checkout.maxDevices).toBe(tc.maxDevices);

      // Concurrent webhook deliveries with different event_ids for same transaction
      const mkBody = (eventId: string) =>
        JSON.stringify({
          event_id: eventId,
          event_type: "transaction.completed",
          data: {
            id: checkout.transactionId,
            status: "completed",
            currency_code: "INR",
            customer_id: `ctm_${tc.tier}`,
            custom_data: { purchase_id: checkout.purchaseId, tier: tc.tier },
            details: { totals: { total: "49900" } },
            items: [{ price: { id: tc.priceId }, quantity: 1 }],
          },
        });

      const bodyA = mkBody(`evt_${tc.tier}_a`);
      const bodyB = mkBody(`evt_${tc.tier}_b`);
      const [sigA, sigB] = await Promise.all([
        signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, bodyA),
        signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, bodyB),
      ]);

      const [resA, resB] = await Promise.all([
        handlePaddleWebhook(env, store, keygen, mailer, {
          rawBody: bodyA,
          signatureHeader: sigA,
          nowSecs: now,
        }),
        handlePaddleWebhook(env, store, keygen, mailer, {
          rawBody: bodyB,
          signatureHeader: sigB,
          nowSecs: now,
        }),
      ]);
      expect([resA.status, resB.status].every((s) => s === 200 || s === 409)).toBe(true);
      expect(issuedCount).toBe(1);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0]!.to).toBe(`buyer_${tc.maxDevices}@example.com`);

      const persisted = await store.getPurchase(checkout.purchaseId);
      expect(persisted?.status).toBe("fulfilled");
      expect(persisted?.deliveryStatus).toBe("accepted");
      expect(persisted?.maxDevices).toBe(tc.maxDevices);

      // Manage link -> session -> device deactivation -> portal session
      await requestManageLink(env, store, mailer, `buyer_${tc.maxDevices}@example.com`);
      expect(manageLinks).toHaveLength(1);
      const token = new URL(manageLinks[0]!.manageUrl).searchParams.get("token")!;

      const session = await resolveManageSession(store, keygen, token);
      expect(session?.license.maxDevices).toBe(tc.maxDevices);
      expect(session?.license.devices).toHaveLength(1);

      const deactivated = await deactivateCustomerDevice(
        store,
        keygen,
        token,
        `mach_${tc.maxDevices}_1`,
      );
      expect(deactivated.ok).toBe(true);
      expect(deactivated.license?.devices).toHaveLength(0);

      const portal = await createAuthenticatedPortalSession(store, paddle, token);
      expect(portalCustomerSeen).toBe(`ctm_${tc.tier}`);
      expect(portal.url).toContain(`ctm_${tc.tier}`);
    }

    // Failed, cancelled & incomplete transactions never generate licenses
    const failStore = new InMemoryPeachStore();
    let failIssued = 0;
    const failKeygen: KeygenAdminGateway = {
      async createPerpetualPeachLicense() {
        failIssued += 1;
        return { licenseId: "lic_should_not_exist", licenseKey: "BAD" };
      },
      async listLicenseDevices(licenseId) {
        return { licenseId, tier: null, licenseKeyMasked: "****", maxDevices: 1, devices: [] };
      },
      async deactivateDevice() {},
    };
    for (const badEvent of [
      { event_id: "evt_fail_1", event_type: "transaction.payment_failed", data: { id: "txn_f1", status: "past_due" } },
      { event_id: "evt_cancel_1", event_type: "transaction.canceled", data: { id: "txn_c1", status: "canceled" } },
      { event_id: "evt_draft_1", event_type: "transaction.completed", data: { id: "txn_d1", status: "draft" } },
    ]) {
      const raw = JSON.stringify(badEvent);
      const sig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, raw);
      const res = await handlePaddleWebhook(env, failStore, failKeygen, null, {
        rawBody: raw,
        signatureHeader: sig,
        nowSecs: now,
      });
      expect(res.status).toBe(200);
    }
    expect(failIssued).toBe(0);

    // SendGrid email failure marks deliveryStatus="failed" (never silently "accepted" or "delivered")
    const emailFailStore = new InMemoryPeachStore();
    const emailFailCheckout = await createPeachCheckout(
      env,
      emailFailStore,
      { async createTransaction() { return { transactionId: "txn_efail" }; } },
      { email: "efail@example.com", tier: "PEACH_1_DEVICE" },
    );
    const emailFailBody = JSON.stringify({
      event_id: "evt_efail",
      event_type: "transaction.completed",
      data: {
        id: "txn_efail",
        status: "completed",
        custom_data: { purchase_id: emailFailCheckout.purchaseId },
        items: [{ price: { id: "pri_peach_1_dev" }, quantity: 1 }],
      },
    });
    const emailFailSig = await signPaddleWebhook(env.PADDLE_WEBHOOK_SECRET!, now, emailFailBody);
    await handlePaddleWebhook(
      env,
      emailFailStore,
      {
        async createPerpetualPeachLicense() { return { licenseId: "lic_efail", licenseKey: "KEY-EFAIL" }; },
        async listLicenseDevices(licenseId) { return { licenseId, tier: "PEACH_1_DEVICE", licenseKeyMasked: "****", maxDevices: 1, devices: [] }; },
        async deactivateDevice() {},
      },
      {
        async sendPeachLicenseEmail() { throw new Error("SendGrid 503"); },
        async sendManageLinkEmail() {},
      },
      { rawBody: emailFailBody, signatureHeader: emailFailSig, nowSecs: now },
    );
    expect((await emailFailStore.getPurchase(emailFailCheckout.purchaseId))?.deliveryStatus).toBe("failed");

    // DB failure propagates cleanly
    const brokenStore = new InMemoryPeachStore();
    brokenStore.createPurchase = async () => {
      throw new Error("Turso connection refused");
    };
    await expect(
      createPeachCheckout(
        env,
        brokenStore,
        { async createTransaction() { return { transactionId: "txn_never" }; } },
        { email: "db@example.com", tier: "PEACH_1_DEVICE" },
      ),
    ).rejects.toThrow(/Turso connection refused/);
  });

  it("validates SendGridEmailGateway delivery acceptance, safe errors, and SendGrid Event Webhook ECDSA tracking", async () => {
    expect(() => new SendGridEmailGateway("", "licenses@a5mos.example")).toThrow(/SENDGRID_API_KEY/);
    expect(() => new SendGridEmailGateway("SG.test_key", "")).toThrow(/SENDGRID_FROM_EMAIL/);

    const originalFetch = globalThis.fetch;
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    try {
      globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return new Response(null, {
          status: 202,
          headers: { "x-message-id": "sg_msg_test_001" },
        });
      }) as typeof fetch;

      const sg = new SendGridEmailGateway("SG.secret_api_key_value", "licenses@a5mos.example", "Atmos");
      await sg.sendPeachLicenseEmail({
        to: "controlled-test@a5mos.example",
        tier: "PEACH_3_DEVICES",
        maxDevices: 3,
        licenseKey: "PEACH-TEST-LICENSE-SECRET",
        purchaseId: "peach_3d_sg_1",
      });
      await sg.sendManageLinkEmail({
        to: "controlled-test@a5mos.example",
        manageUrl: "https://a5mos.vercel.app/manage?token=tok123",
      });

      expect(calls).toHaveLength(2);
      expect(calls[0]!.url).toBe("https://api.sendgrid.com/v3/mail/send");
      const reqHeaders = calls[0]!.init?.headers as Record<string, string>;
      expect(reqHeaders.Authorization).toBe("Bearer SG.secret_api_key_value");
      const sentPayload = JSON.parse(String(calls[0]!.init?.body));
      expect(sentPayload.from).toEqual({ email: "licenses@a5mos.example", name: "Atmos" });
      expect(sentPayload.personalizations[0].to).toEqual([{ email: "controlled-test@a5mos.example" }]);
      expect(sentPayload.personalizations[0].custom_args.purchaseId).toBe("peach_3d_sg_1");

      globalThis.fetch = (async () => new Response("Unauthorized", { status: 401 })) as typeof fetch;
      let errMsg = "";
      try {
        await sg.sendPeachLicenseEmail({
          to: "controlled-test@a5mos.example",
          tier: "PEACH_1_DEVICE",
          maxDevices: 1,
          licenseKey: "PEACH-DO-NOT-LEAK",
          purchaseId: "peach_1d_sg_fail",
        });
      } catch (err) {
        errMsg = err instanceof Error ? err.message : String(err);
      }
      expect(errMsg).toContain("401");
      expect(errMsg).not.toContain("SG.secret_api_key_value");
      expect(errMsg).not.toContain("PEACH-DO-NOT-LEAK");
    } finally {
      globalThis.fetch = originalFetch;
    }

    // SendGrid Signed Event Webhook verification (ECDSA P-256)
    const kp = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    );
    const spki = await crypto.subtle.exportKey("spki", kp.publicKey);
    const pubB64 = btoa(String.fromCharCode(...new Uint8Array(spki)));

    const store = new InMemoryPeachStore();
    await store.createPurchase({
      purchaseId: "peach_sg_evt_1",
      paddleTransactionId: "txn_sg_evt_1",
      paddlePriceId: "pri_peach_1_dev",
      amount: "49900",
      currency: "INR",
      product: "atmos-peach",
      tier: "PEACH_1_DEVICE",
      maxDevices: 1,
      email: "buyer@a5mos.example",
      status: "fulfilled",
      keygenLicenseId: "lic_sg_1",
      deliveryStatus: "accepted",
    });

    const ts = "1796660000";
    const deliveredBody = JSON.stringify([{ event: "delivered", purchaseId: "peach_sg_evt_1" }]);
    const sigBuf = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      kp.privateKey,
      new TextEncoder().encode(`${ts}${deliveredBody}`),
    );
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sigBuf)));

    const badRes = await handleSendGridEventWebhook(
      { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
      store,
      { rawBody: deliveredBody, signatureHeader: "invalid", timestampHeader: ts },
    );
    expect(badRes.status).toBe(401);
    expect((await store.getPurchase("peach_sg_evt_1"))?.deliveryStatus).toBe("accepted");

    const okRes = await handleSendGridEventWebhook(
      { SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: pubB64 },
      store,
      { rawBody: deliveredBody, signatureHeader: sigB64, timestampHeader: ts },
    );
    expect(okRes).toEqual({ status: 200, processed: 1 });
    expect((await store.getPurchase("peach_sg_evt_1"))?.deliveryStatus).toBe("delivered");
  });
});
