import type {
  CustomerLicenseSummary,
  EmailGateway,
  KeygenAdminGateway,
  PeachEnv,
  PeachOrderRecord,
  PeachStore,
  RazorpayGateway,
} from "./peachBackend";

export interface D1DatabaseLike {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<{ success: boolean }>;
      all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
    };
  };
}

export interface CloudflarePeachEnv extends PeachEnv {
  PEACH_DB?: D1DatabaseLike;
}

export class D1PeachStore implements PeachStore {
  constructor(private db: D1DatabaseLike) {}

  async createOrder(order: PeachOrderRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO peach_orders (order_id, amount_paise, currency, product, email, status, payment_id, keygen_license_id, delivery_status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        order.orderId,
        order.amountPaise,
        order.currency,
        order.product,
        order.email,
        order.status,
        order.paymentId,
        order.keygenLicenseId,
        order.deliveryStatus,
      )
      .run();
  }

  async getOrder(orderId: string): Promise<PeachOrderRecord | null> {
    const row = await this.db
      .prepare(`SELECT * FROM peach_orders WHERE order_id = ?1`)
      .bind(orderId)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      orderId: String(row.order_id),
      amountPaise: Number(row.amount_paise),
      currency: String(row.currency),
      product: "atmos-peach",
      email: String(row.email),
      status: String(row.status) as PeachOrderRecord["status"],
      paymentId: row.payment_id ? String(row.payment_id) : null,
      keygenLicenseId: row.keygen_license_id ? String(row.keygen_license_id) : null,
      deliveryStatus: String(row.delivery_status) as PeachOrderRecord["deliveryStatus"],
    };
  }

  async updateOrder(orderId: string, patch: Partial<PeachOrderRecord>): Promise<void> {
    const current = await this.getOrder(orderId);
    if (!current) return;
    await this.db
      .prepare(
        `UPDATE peach_orders
         SET status = ?1, payment_id = ?2, keygen_license_id = ?3, delivery_status = ?4, updated_at = datetime('now')
         WHERE order_id = ?5`,
      )
      .bind(
        patch.status ?? current.status,
        patch.paymentId !== undefined ? patch.paymentId : current.paymentId,
        patch.keygenLicenseId !== undefined ? patch.keygenLicenseId : current.keygenLicenseId,
        patch.deliveryStatus ?? current.deliveryStatus,
        orderId,
      )
      .run();
  }

  async hasWebhookEvent(eventId: string): Promise<boolean> {
    const row = await this.db
      .prepare(`SELECT event_id FROM webhook_events WHERE event_id = ?1`)
      .bind(eventId)
      .first();
    return Boolean(row);
  }

  async recordWebhookEvent(eventId: string, eventType: string): Promise<void> {
    await this.db
      .prepare(`INSERT OR IGNORE INTO webhook_events (event_id, event_type) VALUES (?1, ?2)`)
      .bind(eventId, eventType)
      .run();
  }

  async saveManageToken(tokenHash: string, email: string, expiresAt: number): Promise<void> {
    await this.db
      .prepare(`INSERT INTO manage_tokens (token_hash, email, expires_at) VALUES (?1, ?2, ?3)`)
      .bind(tokenHash, email, expiresAt)
      .run();
  }

  async getManageToken(tokenHash: string): Promise<{ email: string; expiresAt: number } | null> {
    const row = await this.db
      .prepare(`SELECT email, expires_at FROM manage_tokens WHERE token_hash = ?1`)
      .bind(tokenHash)
      .first<{ email: string; expires_at: number }>();
    if (!row) return null;
    return { email: row.email, expiresAt: Number(row.expires_at) };
  }

  async getPaidOrderByEmail(email: string): Promise<PeachOrderRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT * FROM peach_orders WHERE email = ?1 AND status = 'paid' AND keygen_license_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(email)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      orderId: String(row.order_id),
      amountPaise: Number(row.amount_paise),
      currency: String(row.currency),
      product: "atmos-peach",
      email: String(row.email),
      status: "paid",
      paymentId: row.payment_id ? String(row.payment_id) : null,
      keygenLicenseId: row.keygen_license_id ? String(row.keygen_license_id) : null,
      deliveryStatus: String(row.delivery_status) as PeachOrderRecord["deliveryStatus"],
    };
  }
}

export class LiveRazorpayGateway implements RazorpayGateway {
  constructor(private keyId: string, private keySecret: string) {}

  async createOrder(input: {
    amountPaise: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string; amount: number; currency: string }> {
    const auth = btoa(`${this.keyId}:${this.keySecret}`);
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receipt,
        notes: input.notes,
      }),
    });
    if (!res.ok) {
      throw new Error(`Razorpay order creation failed (${res.status}).`);
    }
    const data = (await res.json()) as { id: string; amount: number; currency: string };
    return data;
  }
}

export class LiveKeygenAdminGateway implements KeygenAdminGateway {
  constructor(
    private accountId: string,
    private adminToken: string,
    private policyId: string,
  ) {}

  async createPerpetualPeachLicense(input: {
    email: string;
    orderId: string;
    paymentId: string;
  }): Promise<{ licenseId: string; licenseKey: string }> {
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          "Content-Type": "application/vnd.api+json",
          Accept: "application/vnd.api+json",
        },
        body: JSON.stringify({
          data: {
            type: "licenses",
            attributes: {
              name: "Atmos Peach",
              maxMachines: 2,
              metadata: {
                edition: "peach",
                orderId: input.orderId,
                paymentId: input.paymentId,
                email: input.email,
              },
            },
            relationships: {
              policy: { data: { type: "policies", id: this.policyId } },
            },
          },
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`Keygen license provisioning failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      data: { id: string; attributes: { key: string } };
    };
    return {
      licenseId: json.data.id,
      licenseKey: json.data.attributes.key,
    };
  }

  async listLicenseDevices(licenseId: string): Promise<CustomerLicenseSummary> {
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses/${licenseId}/machines`,
      {
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          Accept: "application/vnd.api+json",
        },
      },
    );
    if (!res.ok) {
      throw new Error(`Keygen device list failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      data: Array<{
        id: string;
        attributes: { fingerprint: string; name?: string; platform?: string; created?: string };
      }>;
    };
    return {
      licenseId,
      licenseKeyMasked: "PEACH-****",
      maxDevices: 2,
      devices: (json.data ?? []).map((m) => ({
        id: m.id,
        name: m.attributes.name || "Windows PC",
        fingerprintShort: (m.attributes.fingerprint || "").slice(0, 12),
        platform: m.attributes.platform || "Windows",
        activatedAt: m.attributes.created || "",
      })),
    };
  }

  async deactivateDevice(_licenseId: string, machineId: string): Promise<void> {
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/machines/${machineId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          Accept: "application/vnd.api+json",
        },
      },
    );
    if (!res.ok && res.status !== 404) {
      throw new Error(`Keygen machine deactivation failed (${res.status}).`);
    }
  }
}

export class ResendEmailGateway implements EmailGateway {
  constructor(private apiKey: string, private from: string) {}

  async sendPeachLicenseEmail(input: {
    to: string;
    licenseKey: string;
    orderId: string;
  }): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [input.to],
        subject: "Your Atmos Peach License Key",
        text: [
          "Thank you for purchasing Atmos Peach (Lifetime license · 2 Windows devices).",
          "",
          `Order ID: ${input.orderId}`,
          `License Key: ${input.licenseKey}`,
          "",
          "To activate:",
          "1. Open Atmos on Windows and go to Settings -> License.",
          "2. Paste your license key and click Activate.",
        ].join("\n"),
      }),
    });
    if (!res.ok) {
      throw new Error(`Email delivery failed (${res.status}).`);
    }
  }

  async sendManageLinkEmail(input: { to: string; manageUrl: string }): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [input.to],
        subject: "Manage Your Atmos Peach Devices",
        text: `Open this link within 30 minutes to view or deactivate your Atmos Peach Windows devices:\n\n${input.manageUrl}`,
      }),
    });
    if (!res.ok) {
      throw new Error(`Manage link email failed (${res.status}).`);
    }
  }
}
