import sgMail from "@sendgrid/mail";
import {
  renderAccountLinkEmail,
  renderFulfillmentFailureEmail,
  renderManageLinkEmail,
  renderPeachLicenseEmail,
  renderTestPeachLicenseEmail,
} from "./emailTemplates.js";
import type { FirebaseAdminEnv } from "./firebaseAdmin.js";
import {
  isValidPeachTier,
  PaddleApiError,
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
} from "./peachBackend.js";

export interface VercelPeachEnv extends PeachEnv, FirebaseAdminEnv {
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
}

export function getEnvFromProcess(): VercelPeachEnv {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env ?? {};
  return {
    TURSO_DATABASE_URL: env.TURSO_DATABASE_URL,
    TURSO_AUTH_TOKEN: env.TURSO_AUTH_TOKEN,
    PADDLE_ENVIRONMENT: env.PADDLE_ENVIRONMENT,
    PADDLE_API_KEY: env.PADDLE_API_KEY,
    PADDLE_CLIENT_TOKEN: env.PADDLE_CLIENT_TOKEN,
    PADDLE_WEBHOOK_SECRET: env.PADDLE_WEBHOOK_SECRET,
    PADDLE_PRICE_ID_PEACH_1_DEVICE: env.PADDLE_PRICE_ID_PEACH_1_DEVICE,
    PADDLE_PRICE_ID_PEACH_3_DEVICES: env.PADDLE_PRICE_ID_PEACH_3_DEVICES,
    PADDLE_PRICE_ID_PEACH_5_DEVICES: env.PADDLE_PRICE_ID_PEACH_5_DEVICES,
    KEYGEN_ACCOUNT_ID: env.KEYGEN_ACCOUNT_ID,
    KEYGEN_ADMIN_TOKEN: env.KEYGEN_ADMIN_TOKEN,
    KEYGEN_POLICY_PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE,
    KEYGEN_POLICY_PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES,
    KEYGEN_POLICY_PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES,
    SENDGRID_API_KEY: env.SENDGRID_API_KEY,
    EMAIL_FROM: env.EMAIL_FROM,
    EMAIL_FROM_NAME: env.EMAIL_FROM_NAME,
    EMAIL_REPLY_TO: env.EMAIL_REPLY_TO,
    SENDGRID_FROM_EMAIL: env.SENDGRID_FROM_EMAIL,
    SENDGRID_FROM_NAME: env.SENDGRID_FROM_NAME,
    SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY: env.SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY,
    PUBLIC_SITE_URL: env.PUBLIC_SITE_URL,
    FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL: env.FIREBASE_CLIENT_EMAIL,
    FIREBASE_PRIVATE_KEY: env.FIREBASE_PRIVATE_KEY,
    FIREBASE_SERVICE_ACCOUNT_JSON: env.FIREBASE_SERVICE_ACCOUNT_JSON,
  };
}

type TursoArg =
  | { type: "null" }
  | { type: "text"; value: string }
  | { type: "integer"; value: string };

function toTursoArg(v: string | number | null | undefined): TursoArg {
  if (v === null || v === undefined) return { type: "null" };
  if (typeof v === "number") return { type: "integer", value: String(Math.trunc(v)) };
  return { type: "text", value: String(v) };
}

function parseTursoRows(result: {
  cols?: Array<{ name: string }>;
  rows?: Array<Array<{ type: string; value?: string | null }>>;
}): Array<Record<string, string | null>> {
  const cols = (result.cols ?? []).map((c) => c.name);
  return (result.rows ?? []).map((row) => {
    const obj: Record<string, string | null> = {};
    cols.forEach((col, idx) => {
      const cell = row[idx];
      obj[col] = !cell || cell.type === "null" ? null : (cell.value ?? null);
    });
    return obj;
  });
}

function rowToPurchase(row: Record<string, string | null>): PeachPurchaseRecord {
  const rawTier = row.tier ?? "PEACH_1_DEVICE";
  const tier: PeachTierId = isValidPeachTier(rawTier) ? rawTier : "PEACH_1_DEVICE";
  return {
    purchaseId: row.order_id ?? "",
    paddleTransactionId: row.paddle_transaction_id ?? null,
    paddleCustomerId: row.paddle_customer_id ?? null,
    paddlePriceId: row.paddle_price_id ?? null,
    amount: row.amount ?? null,
    currency: row.currency ?? null,
    product: "atmos-peach",
    tier,
    maxDevices: Number(row.max_devices ?? PEACH_TIERS[tier].maxDevices),
    email: row.email ?? "",
    firebaseUid: row.firebase_uid ?? null,
    claimedAt: row.claimed_at ?? null,
    claimSource: (row.claim_source as PeachPurchaseRecord["claimSource"]) ?? null,
    createdAt: row.created_at ?? null,
    status: (row.status ?? "pending") as PeachPurchaseRecord["status"],
    keygenLicenseId: row.keygen_license_id ?? null,
    deliveryStatus: (row.delivery_status ?? "pending") as PeachPurchaseRecord["deliveryStatus"],
  };
}

export class TursoPeachStore implements PeachStore {
  private httpUrl: string;

  constructor(databaseUrl: string, private authToken: string) {
    this.httpUrl = databaseUrl.replace(/^libsql:\/\//, "https://").replace(/\/+$/, "");
  }

  private async execute(sql: string, args: Array<string | number | null | undefined> = []) {
    const res = await fetch(`${this.httpUrl}/v2/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            type: "execute",
            stmt: { sql, args: args.map(toTursoArg) },
          },
          { type: "close" },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Turso database request failed (${res.status}).`);
    }
    const data = (await res.json()) as {
      results?: Array<{
        type?: string;
        error?: { message?: string };
        response?: {
          result?: {
            affected_row_count?: number;
            cols?: Array<{ name: string }>;
            rows?: Array<Array<{ type: string; value?: string | null }>>;
          };
        };
      }>;
    };
    const first = data.results?.[0];
    if (first?.type === "error") {
      throw new Error(first.error?.message || "Turso SQL error.");
    }
    return first?.response?.result ?? {};
  }

  private async query(sql: string, args: Array<string | number | null | undefined> = []) {
    return parseTursoRows(await this.execute(sql, args));
  }

  async createPurchase(purchase: PeachPurchaseRecord): Promise<void> {
    await this.query(
      `INSERT INTO peach_orders (order_id, paddle_transaction_id, paddle_customer_id, paddle_price_id, amount, currency, product, tier, max_devices, email, firebase_uid, claimed_at, claim_source, status, keygen_license_id, delivery_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        purchase.purchaseId,
        purchase.paddleTransactionId,
        purchase.paddleCustomerId ?? null,
        purchase.paddlePriceId,
        purchase.amount,
        purchase.currency,
        purchase.product,
        purchase.tier,
        purchase.maxDevices,
        purchase.email,
        purchase.firebaseUid ?? null,
        purchase.claimedAt ?? null,
        purchase.claimSource ?? null,
        purchase.status,
        purchase.keygenLicenseId,
        purchase.deliveryStatus,
      ],
    );
  }

  async getPurchase(purchaseId: string): Promise<PeachPurchaseRecord | null> {
    const rows = await this.query(`SELECT * FROM peach_orders WHERE order_id = ? LIMIT 1`, [
      purchaseId,
    ]);
    return rows[0] ? rowToPurchase(rows[0]) : null;
  }

  async getPurchaseByTransactionId(transactionId: string): Promise<PeachPurchaseRecord | null> {
    const rows = await this.query(
      `SELECT * FROM peach_orders WHERE paddle_transaction_id = ? LIMIT 1`,
      [transactionId],
    );
    return rows[0] ? rowToPurchase(rows[0]) : null;
  }

  async claimPurchaseForFulfillment(purchaseId: string, transactionId: string): Promise<boolean> {
    const result = await this.execute(
      `UPDATE peach_orders
       SET status = 'processing',
           paddle_transaction_id = COALESCE(paddle_transaction_id, ?),
           updated_at = datetime('now')
       WHERE order_id = ? AND status IN ('pending', 'failed') AND keygen_license_id IS NULL`,
      [transactionId, purchaseId],
    );
    return (result.affected_row_count ?? 0) === 1;
  }

  async updatePurchase(purchaseId: string, patch: Partial<PeachPurchaseRecord>): Promise<void> {
    const current = await this.getPurchase(purchaseId);
    if (!current) return;
    await this.query(
      `UPDATE peach_orders
       SET status = ?,
           paddle_transaction_id = ?,
           paddle_customer_id = ?,
           paddle_price_id = ?,
           amount = ?,
           currency = ?,
           tier = ?,
           max_devices = ?,
           keygen_license_id = ?,
           delivery_status = ?,
           updated_at = datetime('now')
       WHERE order_id = ?`,
      [
        patch.status ?? current.status,
        patch.paddleTransactionId !== undefined
          ? patch.paddleTransactionId
          : current.paddleTransactionId,
        patch.paddleCustomerId !== undefined
          ? patch.paddleCustomerId
          : (current.paddleCustomerId ?? null),
        patch.paddlePriceId !== undefined ? patch.paddlePriceId : current.paddlePriceId,
        patch.amount !== undefined ? patch.amount : current.amount,
        patch.currency !== undefined ? patch.currency : current.currency,
        patch.tier ?? current.tier,
        patch.maxDevices ?? current.maxDevices,
        patch.keygenLicenseId !== undefined ? patch.keygenLicenseId : current.keygenLicenseId,
        patch.deliveryStatus ?? current.deliveryStatus,
        purchaseId,
      ],
    );
  }

  async hasWebhookEvent(eventId: string): Promise<boolean> {
    const rows = await this.query(`SELECT event_id FROM webhook_events WHERE event_id = ? LIMIT 1`, [
      eventId,
    ]);
    return rows.length > 0;
  }

  async recordWebhookEvent(eventId: string, eventType: string): Promise<void> {
    await this.query(`INSERT OR IGNORE INTO webhook_events (event_id, event_type) VALUES (?, ?)`, [
      eventId,
      eventType,
    ]);
  }

  async saveManageToken(tokenHash: string, email: string, expiresAt: number): Promise<void> {
    await this.query(`INSERT INTO manage_tokens (token_hash, email, expires_at) VALUES (?, ?, ?)`, [
      tokenHash,
      email,
      expiresAt,
    ]);
  }

  async getManageToken(tokenHash: string): Promise<{ email: string; expiresAt: number } | null> {
    const rows = await this.query(
      `SELECT email, expires_at FROM manage_tokens WHERE token_hash = ? LIMIT 1`,
      [tokenHash],
    );
    if (!rows[0] || !rows[0].email) return null;
    return { email: rows[0].email, expiresAt: Number(rows[0].expires_at ?? 0) };
  }

  async getFulfilledPurchaseByEmail(email: string): Promise<PeachPurchaseRecord | null> {
    const rows = await this.query(
      `SELECT * FROM peach_orders WHERE email = ? AND status = 'fulfilled' AND keygen_license_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    return rows[0] ? rowToPurchase(rows[0]) : null;
  }

  async upsertCustomer(customerId: string, email: string, firebaseUid?: string | null): Promise<void> {
    await this.query(
      `INSERT INTO customers (customer_id, email, firebase_uid) VALUES (?, ?, ?)
       ON CONFLICT(customer_id) DO UPDATE SET
         email = excluded.email,
         firebase_uid = COALESCE(customers.firebase_uid, excluded.firebase_uid),
         updated_at = datetime('now')`,
      [customerId, email, firebaseUid ?? null],
    );
  }

  async getCustomerByEmail(email: string): Promise<{ customerId: string; email: string } | null> {
    const rows = await this.query(
      `SELECT customer_id, email FROM customers WHERE email = ? ORDER BY updated_at DESC LIMIT 1`,
      [email],
    );
    if (!rows[0] || !rows[0].customer_id || !rows[0].email) return null;
    return { customerId: rows[0].customer_id, email: rows[0].email };
  }

  async listPurchasesByFirebaseUid(firebaseUid: string): Promise<PeachPurchaseRecord[]> {
    const rows = await this.query(
      `SELECT * FROM peach_orders WHERE firebase_uid = ? ORDER BY created_at DESC LIMIT 50`,
      [firebaseUid],
    );
    return rows.map(rowToPurchase);
  }

  async saveAccountLinkToken(input: {
    tokenHash: string;
    orderId: string;
    email: string;
    requestedByUid: string;
    expiresAt: number;
  }): Promise<void> {
    await this.query(
      `INSERT INTO account_link_tokens (token_hash, order_id, email, requested_by_uid, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [input.tokenHash, input.orderId, input.email, input.requestedByUid, input.expiresAt],
    );
  }

  async consumeAccountLinkToken(
    tokenHash: string,
    requestedByUid: string,
    nowSecs?: number,
  ): Promise<{ orderId: string; email: string } | null> {
    const now = nowSecs ?? Math.floor(Date.now() / 1000);
    const rows = await this.query(
      `SELECT order_id, email FROM account_link_tokens
       WHERE token_hash = ? AND requested_by_uid = ? AND used_at IS NULL AND expires_at >= ?
       LIMIT 1`,
      [tokenHash, requestedByUid, now],
    );
    if (!rows[0]?.order_id || !rows[0]?.email) return null;
    const upd = await this.execute(
      `UPDATE account_link_tokens SET used_at = ?
       WHERE token_hash = ? AND requested_by_uid = ? AND used_at IS NULL AND expires_at >= ?`,
      [now, tokenHash, requestedByUid, now],
    );
    if ((upd.affected_row_count ?? 0) !== 1) return null;
    return { orderId: rows[0].order_id, email: rows[0].email };
  }

  async claimUnownedOrderForUid(orderId: string, firebaseUid: string): Promise<boolean> {
    const res = await this.execute(
      `UPDATE peach_orders
       SET firebase_uid = ?,
           claimed_at = datetime('now'),
           claim_source = 'link_token',
           updated_at = datetime('now')
       WHERE order_id = ? AND firebase_uid IS NULL AND status = 'fulfilled'`,
      [firebaseUid, orderId],
    );
    return (res.affected_row_count ?? 0) === 1;
  }

  async recordAuditEvent(input: {
    eventType: string;
    firebaseUid: string;
    orderId?: string | null;
    detail?: string | null;
  }): Promise<void> {
    const id = `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    await this.query(
      `INSERT INTO account_audit_events (id, event_type, firebase_uid, order_id, detail)
       VALUES (?, ?, ?, ?, ?)`,
      [id, input.eventType, input.firebaseUid, input.orderId ?? null, input.detail ?? null],
    );
  }
}

export function parsePaddleApiError(status: number, rawBody: string, fallback: string): PaddleApiError {
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: {
        code?: string;
        detail?: string;
        errors?: Array<{ field?: string; message?: string }>;
      };
      meta?: { request_id?: string };
    };
    const code = parsed.error?.code ?? null;
    const detail = parsed.error?.detail ?? fallback;
    const requestId = parsed.meta?.request_id ?? null;
    const fieldErrors = (parsed.error?.errors ?? []).map((e) => ({
      ...(e.field ? { field: e.field } : {}),
      ...(e.message ? { message: e.message } : {}),
    }));
    const parts = [detail];
    if (code) parts.push(`[${code}]`);
    if (fieldErrors.length > 0) {
      parts.push(
        fieldErrors
          .map((e) => [e.field, e.message].filter(Boolean).join(": "))
          .filter(Boolean)
          .join("; "),
      );
    }
    if (requestId) parts.push(`(request_id: ${requestId})`);
    return new PaddleApiError(status, code, parts.join(" "), requestId, fieldErrors);
  } catch {
    return new PaddleApiError(status, null, `${fallback} (${status}).`);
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
      throw parsePaddleApiError(res.status, await res.text(), "Paddle transaction creation failed");
    }
    const json = (await res.json()) as { data?: { id?: string } };
    if (!json.data?.id) {
      throw new Error("Paddle transaction ID missing from API response.");
    }
    return { transactionId: json.data.id };
  }

  async createCustomerPortalSession(customerId: string): Promise<{ url: string }> {
    const baseUrl =
      this.environment === "production"
        ? "https://api.paddle.com"
        : "https://sandbox-api.paddle.com";
    const res = await fetch(`${baseUrl}/customers/${customerId}/portal-sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      throw new Error(`Paddle portal session creation failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      data?: { urls?: { general?: { overview?: string } } };
    };
    const url = json.data?.urls?.general?.overview;
    if (!url) {
      throw new Error("Paddle portal URL missing from API response.");
    }
    return { url };
  }
}

export class LiveKeygenAdminGateway implements KeygenAdminGateway {
  constructor(
    private accountId: string,
    private adminToken: string,
    private policies: Record<PeachTierId, string>,
  ) {}

  private async findLicenseByTransactionId(
    transactionId: string,
  ): Promise<{ licenseId: string; licenseKey: string } | null> {
    if (!transactionId) return null;
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses?metadata[paddleTransactionId]=${encodeURIComponent(transactionId)}`,
      {
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          Accept: "application/vnd.api+json",
        },
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        attributes?: { key?: string; metadata?: { paddleTransactionId?: string } };
      }>;
    };
    const match = (json.data ?? []).find(
      (item) =>
        item.id &&
        item.attributes?.key &&
        item.attributes?.metadata?.paddleTransactionId === transactionId,
    );
    return match?.id && match.attributes?.key
      ? { licenseId: match.id, licenseKey: match.attributes.key }
      : null;
  }

  async getLicenseById(
    licenseId: string,
  ): Promise<{ licenseId: string; licenseKey: string } | null> {
    if (!licenseId) return null;
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses/${licenseId}`,
      {
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          Accept: "application/vnd.api+json",
        },
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { id?: string; attributes?: { key?: string } };
    };
    return json.data?.id && json.data.attributes?.key
      ? { licenseId: json.data.id, licenseKey: json.data.attributes.key }
      : null;
  }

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
    const existing = await this.findLicenseByTransactionId(input.transactionId);
    if (existing) {
      return existing;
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

function parseSenderAddress(raw: string): { email: string; name?: string } {
  const trimmed = raw.trim();
  const match = /^(.*)<([^<>]+)>$/.exec(trimmed);
  if (match) {
    const name = match[1]?.trim().replace(/^["']|["']$/g, "");
    const email = match[2]?.trim() ?? "";
    return name ? { email, name } : { email };
  }
  return { email: trimmed };
}

export function resolveSendGridConfig(env: PeachEnv): {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  replyToEmail: string;
} | null {
  const apiKey = env.SENDGRID_API_KEY?.trim() ?? "";
  const rawFrom = (env.EMAIL_FROM ?? env.SENDGRID_FROM_EMAIL)?.trim() ?? "";
  if (!apiKey || !rawFrom) return null;
  const parsed = parseSenderAddress(rawFrom);
  if (!parsed.email) return null;
  const fromName =
    (env.EMAIL_FROM_NAME ?? env.SENDGRID_FROM_NAME)?.trim() ||
    parsed.name ||
    "A5mos Studio";
  const rawReply = env.EMAIL_REPLY_TO?.trim();
  const replyToEmail = rawReply ? parseSenderAddress(rawReply).email : parsed.email;
  return {
    apiKey,
    fromEmail: parsed.email,
    fromName,
    replyToEmail: replyToEmail || parsed.email,
  };
}

export function createSendGridGatewayFromEnv(env: PeachEnv): SendGridEmailGateway | null {
  const cfg = resolveSendGridConfig(env);
  if (!cfg) return null;
  return new SendGridEmailGateway(cfg.apiKey, cfg.fromEmail, cfg.fromName, cfg.replyToEmail);
}

export class SendGridEmailGateway implements EmailGateway {
  public readonly replyToEmail: string;

  constructor(
    private apiKey: string,
    private fromEmail: string,
    private fromName = "A5mos Studio",
    replyToEmail?: string,
  ) {
    if (!apiKey.trim()) {
      throw new Error("SENDGRID_API_KEY is required.");
    }
    if (!fromEmail.trim()) {
      throw new Error("EMAIL_FROM is required.");
    }
    this.replyToEmail = replyToEmail?.trim() || fromEmail.trim();
  }

  private async sendMessage(msg: {
    to: string;
    subject: string;
    text: string;
    html: string;
    customArgs?: Record<string, string>;
  }): Promise<{ statusCode: number; messageId: string | null }> {
    sgMail.setApiKey(this.apiKey);
    const [response] = await sgMail.send({
      to: msg.to,
      from: {
        email: this.fromEmail,
        name: this.fromName,
      },
      replyTo: this.replyToEmail,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      ...(msg.customArgs ? { customArgs: msg.customArgs } : {}),
    });
    const status = response?.statusCode ?? 0;
    if (status < 200 || status >= 300) {
      throw new Error(`SendGrid API rejected email request (${status}).`);
    }
    const headers = (response?.headers ?? {}) as Record<string, string | undefined>;
    const messageId = headers["x-message-id"] ?? null;
    return { statusCode: status, messageId };
  }

  async sendPeachLicenseEmail(input: {
    to: string;
    tier: PeachTierId;
    maxDevices: number;
    licenseKey: string;
    purchaseId: string;
  }): Promise<void> {
    const rendered = renderPeachLicenseEmail({
      tier: input.tier,
      maxDevices: input.maxDevices,
      licenseKey: input.licenseKey,
      purchaseId: input.purchaseId,
      replyToEmail: this.replyToEmail,
    });
    const result = await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      customArgs: { purchaseId: input.purchaseId, tier: input.tier },
    });
    console.info(
      `[sendgrid] accepted license email purchaseId=${input.purchaseId} messageId=${result.messageId ?? "none"}`,
    );
  }

  async sendManageLinkEmail(input: { to: string; manageUrl: string }): Promise<void> {
    const rendered = renderManageLinkEmail({
      manageUrl: input.manageUrl,
      replyToEmail: this.replyToEmail,
    });
    const result = await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
    console.info(
      `[sendgrid] accepted manage-link email messageId=${result.messageId ?? "none"}`,
    );
  }

  async sendFulfillmentFailureEmail(input: {
    to: string;
    tier: PeachTierId;
    purchaseId: string;
    reason: string;
  }): Promise<void> {
    const rendered = renderFulfillmentFailureEmail({
      tier: input.tier,
      purchaseId: input.purchaseId,
      reason: input.reason,
      replyToEmail: this.replyToEmail,
    });
    const result = await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      customArgs: { purchaseId: input.purchaseId, kind: "failure_notice" },
    });
    console.info(
      `[sendgrid] accepted failure notice purchaseId=${input.purchaseId} messageId=${result.messageId ?? "none"}`,
    );
  }

  async sendTestPeachLicenseEmail(input: {
    to: string;
    tier: PeachTierId;
    maxDevices: number;
    testId: string;
  }): Promise<{ statusCode: number; messageId: string | null }> {
    const rendered = renderTestPeachLicenseEmail({
      tier: input.tier,
      maxDevices: input.maxDevices,
      testId: input.testId,
      replyToEmail: this.replyToEmail,
    });
    const result = await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      customArgs: {
        purchaseId: input.testId,
        testId: input.testId,
        testMode: "true",
        tier: input.tier,
      },
    });
    console.info(
      `[sendgrid:test] accepted testId=${input.testId} status=${result.statusCode} messageId=${result.messageId ?? "none"}`,
    );
    return result;
  }

  async sendAccountLinkEmail(input: {
    to: string;
    orderId: string;
    linkUrl: string;
  }): Promise<void> {
    const rendered = renderAccountLinkEmail({
      orderId: input.orderId,
      linkUrl: input.linkUrl,
      replyToEmail: this.replyToEmail,
    });
    const result = await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
    console.info(
      `[sendgrid] accepted account-link email orderId=${input.orderId} messageId=${result.messageId ?? "none"}`,
    );
  }
}
