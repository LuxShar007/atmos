import { describe, expect, it } from "vitest";
import {
  createPeachOrder,
  deactivateCustomerDevice,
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

describe("Atmos Peach payment, webhook & device management backend", () => {
  const env: PeachEnv = {
    PEACH_PRICE_PAISE: "149900",
    PEACH_CURRENCY: "INR",
    RAZORPAY_KEY_ID: "rzp_test_123",
    RAZORPAY_KEY_SECRET: "rzp_secret_abc",
    RAZORPAY_WEBHOOK_SECRET: "whsec_xyz",
    PUBLIC_SITE_URL: "https://a5mos.vercel.app",
  };

  it("handles full order -> signature check -> idempotent webhook -> email -> device management", async () => {
    const store = new InMemoryPeachStore();
    const razorpay: RazorpayGateway = {
      async createOrder(input) {
        return { id: "order_test_1", amount: input.amountPaise, currency: input.currency };
      },
    };
    let issuedCount = 0;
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
      async createPerpetualPeachLicense() {
        issuedCount += 1;
        return { licenseId: `lic_${issuedCount}`, licenseKey: "PEACH-MOCK-KEY-0001" };
      },
      async listLicenseDevices(licenseId) {
        return {
          licenseId,
          licenseKeyMasked: "PEAC-****-0001",
          maxDevices: 2,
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

    // 1. Create order (server-controlled amount)
    const created = await createPeachOrder(env, store, razorpay, "buyer@example.com");
    expect(created.orderId).toBe("order_test_1");
    expect(created.amountPaise).toBe(149900);

    // 2. Reject mismatched browser payment signature
    const badSig = await verifyCheckoutPayment(env, store, {
      orderId: "order_test_1",
      paymentId: "pay_1",
      signature: "deadbeef",
    });
    expect(badSig.verified).toBe(false);

    // 3. Accept valid browser payment signature (still awaits webhook before issuing license)
    const validPaySig = await hmacSha256Hex(env.RAZORPAY_KEY_SECRET!, "order_test_1|pay_1");
    const goodSig = await verifyCheckoutPayment(env, store, {
      orderId: "order_test_1",
      paymentId: "pay_1",
      signature: validPaySig,
    });
    expect(goodSig.verified).toBe(true);
    expect(issuedCount).toBe(0);

    // 4. Reject fake webhook signature
    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_1",
            order_id: "order_test_1",
            amount: 149900,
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

    // 5. Reject mismatched amount
    const wrongAmountBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_1",
            order_id: "order_test_1",
            amount: 100,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const wrongAmtSig = await hmacSha256Hex(env.RAZORPAY_WEBHOOK_SECRET!, wrongAmountBody);
    const wrongAmtRes = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: wrongAmountBody,
      signature: wrongAmtSig,
      eventId: "evt_wrong_amt",
    });
    expect(wrongAmtRes.status).toBe(422);
    expect(issuedCount).toBe(0);

    // 6. Valid webhook issues exactly 1 license and sends email
    const validWhSig = await hmacSha256Hex(env.RAZORPAY_WEBHOOK_SECRET!, webhookBody);
    const whOk = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: webhookBody,
      signature: validWhSig,
      eventId: "evt_1",
    });
    expect(whOk).toEqual({ status: 200, outcome: "license_issued" });
    expect(issuedCount).toBe(1);
    expect(sentEmails[0]?.body).toBe("PEACH-MOCK-KEY-0001");

    // 7. Duplicate webhook event ID & duplicate event for same order do NOT issue a 2nd license
    const dupEvt = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: webhookBody,
      signature: validWhSig,
      eventId: "evt_1",
    });
    expect(dupEvt.outcome).toBe("duplicate_event_ignored");
    const dupOrder = await handleRazorpayWebhook(env, store, keygen, mailer, {
      rawBody: webhookBody,
      signature: validWhSig,
      eventId: "evt_2_different_id",
    });
    expect(dupOrder.outcome).toBe("license_already_issued");
    expect(issuedCount).toBe(1);

    // 8. Customer device management flow
    await requestManageLink(env, store, mailer, "buyer@example.com");
    const manageUrl = sentEmails[1]!.body;
    const token = new URL(manageUrl).searchParams.get("token")!;
    const session = await resolveManageSession(store, keygen, token);
    expect(session?.license.devices.length).toBe(1);

    const afterDeactivate = await deactivateCustomerDevice(store, keygen, token, "mach_1");
    expect(afterDeactivate.ok).toBe(true);
    expect(afterDeactivate.license?.devices.length).toBe(0);
  });
});
