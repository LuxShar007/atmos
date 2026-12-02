import { describe, expect, it } from "vitest";
import {
  createPeachOrder,
  deactivateCustomerDevice,
  getPublicPeachConfig,
  handleRazorpayWebhook,
  hmacSha256Hex,
  requestManageLink,
  resolveManageSession,
  verifyCheckoutPayment,
  type CustomerDevice,
  type EmailGateway,
  type KeygenAdminGateway,
  type PeachEnv,
  type PeachOrderRecord,
  type PeachStore,
  type RazorpayGateway,
} from "../functions/lib/peachBackend";

class InMemoryPeachStore implements PeachStore {
  orders = new Map<string, PeachOrderRecord>();
  events = new Set<string>();
  tokens = new Map<string, { email: string; expiresAt: number }>();

  async createOrder(order: PeachOrderRecord) {
    this.orders.set(order.orderId, { ...order });
  }
  async getOrder(orderId: string) {
    return this.orders.get(orderId) ?? null;
  }
  async updateOrder(orderId: string, patch: Partial<PeachOrderRecord>) {
    const cur = this.orders.get(orderId);
    if (cur) this.orders.set(orderId, { ...cur, ...patch });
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
  async getPaidOrderByEmail(email: string) {
    for (const o of this.orders.values()) {
      if (o.email === email && o.status === "paid" && o.keygenLicenseId) return o;
    }
    return null;
  }
}

describe("Atmos Peach 1, 3, and 5 device payment, webhook & device management backend", () => {
  const env: PeachEnv = {
    PEACH_1_DEVICE_PRICE_PAISE: "99900",
    PEACH_3_DEVICES_PRICE_PAISE: "199900",
    PEACH_5_DEVICES_PRICE_PAISE: "299900",
    PEACH_CURRENCY: "INR",
    RAZORPAY_KEY_ID: "rzp_test_123",
    RAZORPAY_KEY_SECRET: "rzp_secret_abc",
    RAZORPAY_WEBHOOK_SECRET: "whsec_xyz",
    PUBLIC_SITE_URL: "https://a5mos.vercel.app",
  };

  it("exposes independent server-configured pricing for all three tiers", () => {
    const cfg = getPublicPeachConfig(env);
    expect(cfg.tiers.map((t) => [t.tier, t.maxDevices, t.amountPaise])).toEqual([
      ["PEACH_1_DEVICE", 1, 99900],
      ["PEACH_3_DEVICES", 3, 199900],
      ["PEACH_5_DEVICES", 5, 299900],
    ]);

    const unconfigured = getPublicPeachConfig({});
    expect(unconfigured.tiers.every((t) => !t.configured && t.amountPaise === null)).toBe(true);
  });

  it("handles order -> signature check -> idempotent webhook -> email -> device management for 3-device tier", async () => {
    const store = new InMemoryPeachStore();
    const razorpay: RazorpayGateway = {
      async createOrder(input) {
        return { id: "order_3dev_1", amount: input.amountPaise, currency: input.currency };
      },
    };
    let issuedCount = 0;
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
        sentEmails.push({ to: input.to, body: input.licenseKey });
      },
      async sendManageLinkEmail(input) {
        sentEmails.push({ to: input.to, body: input.manageUrl });
      },
    };

    const created = await createPeachOrder(env, store, razorpay, {
      email: "buyer@example.com",
      tier: "PEACH_3_DEVICES",
    });
    expect(created.orderId).toBe("order_3dev_1");
    expect(created.tier).toBe("PEACH_3_DEVICES");
    expect(created.maxDevices).toBe(3);
    expect(created.amountPaise).toBe(199900);

    const badSig = await verifyCheckoutPayment(env, store, {
      orderId: "order_3dev_1",
      paymentId: "pay_1",
      signature: "deadbeef",
    });
    expect(badSig.verified).toBe(false);

    const validPaySig = await hmacSha256Hex(env.RAZORPAY_KEY_SECRET!, "order_3dev_1|pay_1");
    const goodSig = await verifyCheckoutPayment(env, store, {
      orderId: "order_3dev_1",
      paymentId: "pay_1",
      signature: validPaySig,
    });
    expect(goodSig.verified).toBe(true);
    expect(issuedCount).toBe(0);

    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_1",
            order_id: "order_3dev_1",
            amount: 199900,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const fakeWebhook = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: webhookBody,
      signature: "bad_sig",
      eventId: "evt_1",
    });
    expect(fakeWebhook.status).toBe(401);
    expect(issuedCount).toBe(0);

    const validWhSig = await hmacSha256Hex(env.RAZORPAY_WEBHOOK_SECRET!, webhookBody);
    const whOk = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: webhookBody,
      signature: validWhSig,
      eventId: "evt_1",
    });
    expect(whOk).toEqual({ status: 200, outcome: "license_issued" });
    expect(issuedCount).toBe(1);
    expect(lastIssuedTier).toBe("PEACH_3_DEVICES:3");
    expect(sentEmails[0]?.body).toBe("PEACH-3DEV-MOCK-0001");

    const dupEvt = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: webhookBody,
      signature: validWhSig,
      eventId: "evt_1",
    });
    expect(dupEvt.outcome).toBe("duplicate_event_ignored");
    expect(issuedCount).toBe(1);

    await requestManageLink(env, store, mailer, "buyer@example.com");
    const manageUrl = sentEmails[1]!.body;
    const token = new URL(manageUrl).searchParams.get("token")!;
    const session = await resolveManageSession(store, keygen, token);
    expect(session?.license.tier).toBe("PEACH_3_DEVICES");
    expect(session?.license.maxDevices).toBe(3);

    const afterDeactivate = await deactivateCustomerDevice(store, keygen, token, "mach_1");
    expect(afterDeactivate.ok).toBe(true);
    expect(afterDeactivate.license?.devices.length).toBe(0);
  });
});
