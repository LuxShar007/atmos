import {
  isValidPeachTier,
  PEACH_TIERS,
  type CustomerLicenseSummary,
  type EmailGateway,
  type KeygenAdminGateway,
  type PaddleEnvironment,
  type PaddleGateway,
  type PeachEnv,
  type PeachPurchaseRecord,
  type PeachStore,
  type PeachTierId,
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

function rowToPurchase(row: Record<string, unknown>): PeachPurchaseRecord {
  const rawTier = String(row.tier ?? "PEACH_1_DEVICE");
  const tier: PeachTierId = isValidPeachTier(rawTier) ? rawTier : "PEACH_1_DEVICE";
  return {
    purchaseId: String(row.order_id),
    paddleTransactionId: row.paddle_transaction_id ? String(row.paddle_transaction_id) : null,
    paddlePriceId: row.paddle_price_id ? String(row.paddle_price_id) : null,
    amount: row.amount ? String(row.amount) : null,
    currency: row.currency ? String(row.currency) : null,
    product: "atmos-peach",
    tier,
    maxDevices: Number(row.max_devices ?? PEACH_TIERS[tier].maxDevices),
    email: String(row.email),
    status: String(row.status) as PeachPurchaseRecord["status"],
    keygenLicenseId: row.keygen_license_id ? String(row.keygen_license_id) : null,
    deliveryStatus: String(row.delivery_status) as PeachPurchaseRecord["deliveryStatus"],
  };
}

export class D1PeachStore implements PeachStore {
  constructor(private db: D1DatabaseLike) {}

  async createPurchase(purchase: PeachPurchaseRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO peach_orders (order_id, paddle_transaction_id, paddle_price_id, amount, currency, product, tier, max_devices, email, status, keygen_license_id, delivery_status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
      )
      .bind(
        purchase.purchaseId,
        purchase.paddleTransactionId,
        purchase.paddlePriceId,
        purchase.amount,
        purchase.currency,
        purchase.product,
        purchase.tier,
        purchase.maxDevices,
        purchase.email,
        purchase.status,
        purchase.keygenLicenseId,
        purchase.deliveryStatus,
      )
      .run();
  }

  async getPurchase(purchaseId: string): Promise<PeachPurchaseRecord | null> {
    const row = await this.db
      .prepare(`SELECT * FROM peach_orders WHERE order_id = ?1`)
      .bind(purchaseId)
      .first<Record<string, unknown>>();
    return row ? rowToPurchase(row) : null;
  }

  async getPurchaseByTransactionId(transactionId: string): Promise<PeachPurchaseRecord | null> {
    const row = await this.db
      .prepare(`SELECT * FROM peach_orders WHERE paddle_transaction_id = ?1`)
      .bind(transactionId)
      .first<Record<string, unknown>>();
    return row ? rowToPurchase(row) : null;
  }

  async updatePurchase(purchaseId: string, patch: Partial<PeachPurchaseRecord>): Promise<void> {
    const current = await this.getPurchase(purchaseId);
    if (!current) return;
    await this.db
      .prepare(
        `UPDATE peach_orders
         SET status = ?1,
             paddle_transaction_id = ?2,
             paddle_price_id = ?3,
             amount = ?4,
             currency = ?5,
             tier = ?6,
             max_devices = ?7,
             keygen_license_id = ?8,
             delivery_status = ?9,
             updated_at = datetime('now')
         WHERE order_id = ?10`,
      )
      .bind(
        patch.status ?? current.status,
        patch.paddleTransactionId !== undefined
          ? patch.paddleTransactionId
          : current.paddleTransactionId,
        patch.paddlePriceId !== undefined ? patch.paddlePriceId : current.paddlePriceId,
        patch.amount !== undefined ? patch.amount : current.amount,
        patch.currency !== undefined ? patch.currency : current.currency,
        patch.tier ?? current.tier,
        patch.maxDevices ?? current.maxDevices,
        patch.keygenLicenseId !== undefined ? patch.keygenLicenseId : current.keygenLicenseId,
        patch.deliveryStatus ?? current.deliveryStatus,
        purchaseId,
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

  async getFulfilledPurchaseByEmail(email: string): Promise<PeachPurchaseRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT * FROM peach_orders WHERE email = ?1 AND status = 'fulfilled' AND keygen_license_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(email)
      .first<Record<string, unknown>>();
    return row ? rowToPurchase(row) : null;
  }
}

export class LivePaddleGateway implements PaddleGateway {
  constructor(
    private apiKey: string,
    private environment: PaddleEnvironment,
  ) {}

  async createTransaction(input: {
    priceId: string;
    email: string;
    purchaseId: string;
    tier: PeachTierId;
  }): Promise<{ transactionId: string }> {
    const baseUrl =
      this.environment === "production"
        ? "https://api.paddle.com"
        : "https://sandbox-api.paddle.com";
    const res = await fetch(`${baseUrl}/transactions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        collection_mode: "automatic",
        items: [{ price_id: input.priceId, quantity: 1 }],
        custom_data: {
          purchase_id: input.purchaseId,
          tier: input.tier,
          customer_email: input.email,
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Paddle transaction creation failed (${res.status}).`);
    }
    const json = (await res.json()) as { data?: { id?: string } };
    if (!json.data?.id) {
      throw new Error("Paddle transaction ID missing from API response.");
    }
    return { transactionId: json.data.id };
  }
}

export class LiveKeygenAdminGateway implements KeygenAdminGateway {
  constructor(
    private accountId: string,
    private adminToken: string,
    private policies: Record<PeachTierId, string>,
  ) {}

  async createPerpetualPeachLicense(input: {
    email: string;
    tier: PeachTierId;
    maxDevices: number;
    purchaseId: string;
    transactionId: string;
  }): Promise<{ licenseId: string; licenseKey: string }> {
    const policyId = this.policies[input.tier];
    if (!policyId) {
      throw new Error(`Keygen policy ID is not configured for tier ${input.tier}.`);
    }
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
              name: PEACH_TIERS[input.tier].label,
              maxMachines: input.maxDevices,
              metadata: {
                edition: "peach",
                tier: input.tier,
                maxDevices: input.maxDevices,
                purchaseId: input.purchaseId,
                paddleTransactionId: input.transactionId,
                email: input.email,
              },
            },
            relationships: {
              policy: { data: { type: "policies", id: policyId } },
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
    const [licRes, machRes] = await Promise.all([
      fetch(`https://api.keygen.sh/v1/accounts/${this.accountId}/licenses/${licenseId}`, {
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          Accept: "application/vnd.api+json",
        },
      }),
      fetch(
        `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses/${licenseId}/machines`,
        {
          headers: {
            Authorization: `Bearer ${this.adminToken}`,
            Accept: "application/vnd.api+json",
          },
        },
      ),
    ]);
    if (!machRes.ok) {
      throw new Error(`Keygen device list failed (${machRes.status}).`);
    }
    const licJson = licRes.ok
      ? ((await licRes.json()) as {
          data?: {
            attributes?: { maxMachines?: number; metadata?: { tier?: string } };
          };
        })
      : null;
    const rawTier = licJson?.data?.attributes?.metadata?.tier ?? "";
    const tier = isValidPeachTier(rawTier) ? rawTier : null;
    const maxDevices = Number(licJson?.data?.attributes?.maxMachines ?? 0);

    const machJson = (await machRes.json()) as {
      data: Array<{
        id: string;
        attributes: { fingerprint: string; name?: string; platform?: string; created?: string };
      }>;
    };
    return {
      licenseId,
      tier,
      licenseKeyMasked: "PEACH-****",
      maxDevices,
      devices: (machJson.data ?? []).map((m) => ({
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
    tier: PeachTierId;
    maxDevices: number;
    licenseKey: string;
    purchaseId: string;
  }): Promise<void> {
    const tierMeta = PEACH_TIERS[input.tier];
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [input.to],
        subject: `Your ${tierMeta.label} License Key`,
        text: [
          `Thank you for purchasing ${tierMeta.label} (Lifetime license · ${tierMeta.subtitle}).`,
          "",
          `Purchase Reference: ${input.purchaseId}`,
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
