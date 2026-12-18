import sgMail from "@sendgrid/mail";
import {
  renderFulfillmentFailureEmail,
  renderKeyReplacementEmail,
  renderManageLinkEmail,
  renderPeachLicenseEmail,
  renderSecurityAlertEmail,
  renderTestPeachLicenseEmail,
  renderVerificationOtpEmail,
} from "./emailTemplates.js";
import {
  isValidPeachTier,
  PaddleApiError,
  PEACH_TIERS,
  type ActivationChallengeRecord,
  type ChallengePurpose,
  type CustomerDevice,
  type CustomerLicenseSummary,
  type DeviceTokenRecord,
  type EmailGateway,
  type KeygenAdminGateway,
  type PaddleEnvironment,
  type PaddleGateway,
  type PeachEnv,
  type PeachPurchaseRecord,
  type PeachStore,
  type PeachTierId,
  type RecoveryCredentialRecord,
} from "./peachBackend.js";

export interface VercelPeachEnv extends PeachEnv {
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
    ATMOS_LICENSE_SIGNING_PRIVATE_KEY: env.ATMOS_LICENSE_SIGNING_PRIVATE_KEY,
    ATMOS_OTP_PEPPER: env.ATMOS_OTP_PEPPER,
    PEACH_SALES_ENABLED: env.PEACH_SALES_ENABLED,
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
    status: (row.status ?? "pending") as PeachPurchaseRecord["status"],
    keygenLicenseId: row.keygen_license_id ?? null,
    deliveryStatus: (row.delivery_status ?? "pending") as PeachPurchaseRecord["deliveryStatus"],
  };
}

export class TursoPeachStore implements PeachStore {
  private httpUrl: string;
  private securitySchemaReady = false;

  constructor(databaseUrl: string, private authToken: string) {
    this.httpUrl = databaseUrl.replace(/^libsql:\/\//, "https://").replace(/\/+$/, "");
  }

  private async ensureSecurityTables(): Promise<void> {
    if (this.securitySchemaReady) return;
    await this.execute(
      `CREATE TABLE IF NOT EXISTS activation_challenges (
        challenge_id TEXT PRIMARY KEY,
        purpose TEXT NOT NULL,
        order_id TEXT NOT NULL,
        keygen_license_id TEXT NOT NULL,
        email TEXT NOT NULL,
        device_fingerprint TEXT NOT NULL,
        otp_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 5,
        expires_at INTEGER NOT NULL,
        consumed_at INTEGER,
        created_at INTEGER NOT NULL
      )`,
    );
    await this.execute(
      `CREATE TABLE IF NOT EXISTS peach_recovery_credentials (
        order_id TEXT PRIMARY KEY,
        keygen_license_id TEXT NOT NULL,
        recovery_hash TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        rotated_at TEXT
      )`,
    );
    await this.execute(
      `CREATE TABLE IF NOT EXISTS peach_device_tokens (
        token_hash TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        keygen_license_id TEXT NOT NULL,
        device_fingerprint TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        revoked_at TEXT
      )`,
    );
    await this.execute(
      `CREATE TABLE IF NOT EXISTS peach_security_events (
        event_id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        metadata_json TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    );
    this.securitySchemaReady = true;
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
      `INSERT INTO peach_orders (order_id, paddle_transaction_id, paddle_customer_id, paddle_price_id, amount, currency, product, tier, max_devices, email, status, keygen_license_id, delivery_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

  async upsertCustomer(customerId: string, email: string): Promise<void> {
    await this.query(
      `INSERT INTO customers (customer_id, email) VALUES (?, ?)
       ON CONFLICT(customer_id) DO UPDATE SET email = excluded.email, updated_at = datetime('now')`,
      [customerId, email],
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

  async getPurchaseByLicenseId(licenseId: string): Promise<PeachPurchaseRecord | null> {
    const rows = await this.query(
      `SELECT * FROM peach_orders WHERE keygen_license_id = ? LIMIT 1`,
      [licenseId],
    );
    return rows[0] ? rowToPurchase(rows[0]) : null;
  }

  async consumeManageToken(tokenHash: string): Promise<void> {
    await this.execute(
      `UPDATE manage_tokens SET used_at = CAST(strftime('%s', 'now') AS INTEGER) WHERE token_hash = ? AND used_at IS NULL`,
      [tokenHash],
    );
  }

  async saveActivationChallenge(challenge: ActivationChallengeRecord): Promise<void> {
    await this.ensureSecurityTables();
    await this.execute(
      `INSERT INTO activation_challenges (challenge_id, purpose, order_id, keygen_license_id, email, device_fingerprint, otp_hash, attempts, max_attempts, expires_at, consumed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        challenge.challengeId,
        challenge.purpose,
        challenge.orderId,
        challenge.keygenLicenseId,
        challenge.email,
        challenge.deviceFingerprint,
        challenge.otpHash,
        challenge.attempts,
        challenge.maxAttempts,
        challenge.expiresAt,
        challenge.consumedAt,
        challenge.createdAt,
      ],
    );
  }

  async getLatestActivationChallenge(
    email: string,
    purpose: ChallengePurpose,
  ): Promise<ActivationChallengeRecord | null> {
    await this.ensureSecurityTables();
    const rows = await this.query(
      `SELECT * FROM activation_challenges WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1`,
      [email, purpose],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      challengeId: r.challenge_id ?? "",
      purpose: (r.purpose ?? "activate") as ChallengePurpose,
      orderId: r.order_id ?? "",
      keygenLicenseId: r.keygen_license_id ?? "",
      email: r.email ?? "",
      deviceFingerprint: r.device_fingerprint ?? "",
      otpHash: r.otp_hash ?? "",
      attempts: Number(r.attempts ?? 0),
      maxAttempts: Number(r.max_attempts ?? 5),
      expiresAt: Number(r.expires_at ?? 0),
      consumedAt: r.consumed_at !== null ? Number(r.consumed_at) : null,
      createdAt: Number(r.created_at ?? 0),
    };
  }

  async getActivationChallenge(challengeId: string): Promise<ActivationChallengeRecord | null> {
    await this.ensureSecurityTables();
    const rows = await this.query(
      `SELECT * FROM activation_challenges WHERE challenge_id = ? LIMIT 1`,
      [challengeId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      challengeId: r.challenge_id ?? "",
      purpose: (r.purpose ?? "activate") as ChallengePurpose,
      orderId: r.order_id ?? "",
      keygenLicenseId: r.keygen_license_id ?? "",
      email: r.email ?? "",
      deviceFingerprint: r.device_fingerprint ?? "",
      otpHash: r.otp_hash ?? "",
      attempts: Number(r.attempts ?? 0),
      maxAttempts: Number(r.max_attempts ?? 5),
      expiresAt: Number(r.expires_at ?? 0),
      consumedAt: r.consumed_at !== null ? Number(r.consumed_at) : null,
      createdAt: Number(r.created_at ?? 0),
    };
  }

  async incrementChallengeAttempts(challengeId: string): Promise<number> {
    await this.ensureSecurityTables();
    await this.execute(
      `UPDATE activation_challenges SET attempts = attempts + 1 WHERE challenge_id = ?`,
      [challengeId],
    );
    const rows = await this.query(
      `SELECT attempts FROM activation_challenges WHERE challenge_id = ? LIMIT 1`,
      [challengeId],
    );
    return Number(rows[0]?.attempts ?? 5);
  }

  async consumeActivationChallenge(challengeId: string, nowSecs: number): Promise<boolean> {
    await this.ensureSecurityTables();
    const res = await this.execute(
      `UPDATE activation_challenges SET consumed_at = ?
       WHERE challenge_id = ? AND consumed_at IS NULL AND expires_at >= ? AND attempts < max_attempts`,
      [nowSecs, challengeId, nowSecs],
    );
    return (res.affected_row_count ?? 0) > 0;
  }

  async getRecoveryCredential(orderId: string): Promise<RecoveryCredentialRecord | null> {
    await this.ensureSecurityTables();
    const rows = await this.query(
      `SELECT * FROM peach_recovery_credentials WHERE order_id = ? LIMIT 1`,
      [orderId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      orderId: r.order_id ?? "",
      keygenLicenseId: r.keygen_license_id ?? "",
      recoveryHash: r.recovery_hash ?? "",
      version: Number(r.version ?? 1),
    };
  }

  async saveRecoveryCredential(record: RecoveryCredentialRecord): Promise<void> {
    await this.ensureSecurityTables();
    await this.execute(
      `INSERT INTO peach_recovery_credentials (order_id, keygen_license_id, recovery_hash, version)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(order_id) DO UPDATE SET
         keygen_license_id = excluded.keygen_license_id,
         recovery_hash = excluded.recovery_hash,
         version = excluded.version,
         rotated_at = datetime('now')`,
      [record.orderId, record.keygenLicenseId, record.recoveryHash, record.version],
    );
  }

  async saveDeviceToken(record: DeviceTokenRecord): Promise<void> {
    await this.ensureSecurityTables();
    await this.execute(
      `INSERT INTO peach_device_tokens (token_hash, order_id, keygen_license_id, device_fingerprint, revoked_at)
       VALUES (?, ?, ?, ?, NULL)
       ON CONFLICT(token_hash) DO UPDATE SET
         keygen_license_id = excluded.keygen_license_id,
         revoked_at = NULL`,
      [record.tokenHash, record.orderId, record.keygenLicenseId, record.deviceFingerprint],
    );
  }

  async getDeviceToken(tokenHash: string): Promise<DeviceTokenRecord | null> {
    await this.ensureSecurityTables();
    const rows = await this.query(
      `SELECT * FROM peach_device_tokens WHERE token_hash = ? LIMIT 1`,
      [tokenHash],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      tokenHash: r.token_hash ?? "",
      orderId: r.order_id ?? "",
      keygenLicenseId: r.keygen_license_id ?? "",
      deviceFingerprint: r.device_fingerprint ?? "",
      revokedAt: r.revoked_at ?? null,
    };
  }

  async revokeDeviceTokensForOrder(orderId: string): Promise<void> {
    await this.ensureSecurityTables();
    await this.execute(
      `UPDATE peach_device_tokens SET revoked_at = datetime('now') WHERE order_id = ? AND revoked_at IS NULL`,
      [orderId],
    );
  }

  async recordSecurityEvent(input: {
    eventId: string;
    orderId: string;
    eventType: string;
    metadataJson?: string | null;
  }): Promise<void> {
    await this.ensureSecurityTables();
    await this.execute(
      `INSERT INTO peach_security_events (event_id, order_id, event_type, metadata_json) VALUES (?, ?, ?, ?)`,
      [input.eventId, input.orderId, input.eventType, input.metadataJson ?? null],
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

  private getBaseUrl(): string {
    return this.environment === "production"
      ? "https://api.paddle.com"
      : "https://sandbox-api.paddle.com";
  }

  async previewPrices(input: {
    priceId: string;
    countryCode: string;
  }): Promise<{
    currencyCode: string;
    total: string | null;
    formattedTotal: string | null;
  }> {
    const res = await fetch(`${this.getBaseUrl()}/pricing-preview`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items: [{ price_id: input.priceId, quantity: 1 }],
        address: { country_code: input.countryCode },
      }),
    });
    if (!res.ok) {
      throw parsePaddleApiError(res.status, await res.text(), "Paddle pricing preview failed");
    }
    const json = (await res.json()) as {
      data?: {
        currency_code?: string;
        details?: {
          line_items?: Array<{
            totals?: { total?: string };
            formatted_totals?: { total?: string };
          }>;
        };
      };
    };
    const currencyCode = json.data?.currency_code?.trim().toUpperCase();
    if (!currencyCode) {
      throw new Error("Paddle pricing preview missing currency_code.");
    }
    const firstLine = json.data?.details?.line_items?.[0];
    return {
      currencyCode,
      total: firstLine?.totals?.total ?? null,
      formattedTotal: firstLine?.formatted_totals?.total ?? null,
    };
  }

  async createTransaction(input: {
    priceId: string;
    email: string;
    purchaseId: string;
    tier: PeachTierId;
    currencyCode?: string | null;
    countryCode?: string | null;
  }): Promise<{ transactionId: string }> {
    const res = await fetch(`${this.getBaseUrl()}/transactions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        collection_mode: "automatic",
        ...(input.currencyCode ? { currency_code: input.currencyCode } : {}),
        items: [{ price_id: input.priceId, quantity: 1 }],
        custom_data: {
          purchase_id: input.purchaseId,
          tier: input.tier,
          customer_email: input.email,
          ...(input.countryCode ? { country_code: input.countryCode } : {}),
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
  ): Promise<{ licenseId: string; licenseKey: string; status?: string } | null> {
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
      data?: { id?: string; attributes?: { key?: string; status?: string } };
    };
    return json.data?.id && json.data.attributes?.key
      ? {
          licenseId: json.data.id,
          licenseKey: json.data.attributes.key,
          status: json.data.attributes.status,
        }
      : null;
  }

  async validateLicenseKey(licenseKey: string): Promise<{
    valid: boolean;
    licenseId: string | null;
    tier: PeachTierId | null;
    maxDevices: number;
    status: string | null;
  }> {
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses/actions/validate-key`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          "Content-Type": "application/vnd.api+json",
          Accept: "application/vnd.api+json",
        },
        body: JSON.stringify({ meta: { key: licenseKey.trim() } }),
      },
    );
    const json = (await res.json()) as {
      meta?: { valid?: boolean; code?: string };
      data?: {
        id?: string;
        attributes?: {
          status?: string;
          maxMachines?: number;
          metadata?: { tier?: string };
        };
      };
    };
    const licenseId = json.data?.id ?? null;
    const rawTier = json.data?.attributes?.metadata?.tier ?? "";
    const tier = isValidPeachTier(rawTier) ? rawTier : null;
    const maxDevices = Number(json.data?.attributes?.maxMachines ?? (tier ? PEACH_TIERS[tier].maxDevices : 1));
    const status = json.data?.attributes?.status ?? null;
    const valid = Boolean(res.ok && json.meta?.valid && licenseId && (!status || status.toUpperCase() === "ACTIVE"));
    return { valid, licenseId, tier, maxDevices, status };
  }

  async activateMachine(input: {
    licenseId: string;
    fingerprint: string;
    name: string;
    platform: string;
  }): Promise<
    | { ok: true; machineId: string; devices: CustomerDevice[] }
    | { ok: false; code: "device_limit_reached"; maxDevices: number; devices: CustomerDevice[] }
    | { ok: false; code: "invalid_license" | "error"; message: string }
  > {
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/machines`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          "Content-Type": "application/vnd.api+json",
          Accept: "application/vnd.api+json",
        },
        body: JSON.stringify({
          data: {
            type: "machines",
            attributes: {
              fingerprint: input.fingerprint,
              name: input.name,
              platform: input.platform,
            },
            relationships: {
              license: { data: { type: "licenses", id: input.licenseId } },
            },
          },
        }),
      },
    );

    if (res.ok) {
      const created = (await res.json()) as { data?: { id?: string } };
      const summary = await this.listLicenseDevices(input.licenseId);
      return {
        ok: true,
        machineId: created.data?.id ?? "",
        devices: summary.devices,
      };
    }

    const errText = await res.text();
    if (res.status === 422 && errText.includes("MACHINE_LIMIT_EXCEEDED")) {
      const summary = await this.listLicenseDevices(input.licenseId);
      return {
        ok: false,
        code: "device_limit_reached",
        maxDevices: summary.maxDevices,
        devices: summary.devices,
      };
    }
    if (res.status === 422 && errText.includes("FINGERPRINT_TAKEN")) {
      const summary = await this.listLicenseDevices(input.licenseId);
      const existing = summary.devices.find((d) => d.fingerprintShort === input.fingerprint);
      return {
        ok: true,
        machineId: existing?.id ?? "",
        devices: summary.devices,
      };
    }
    if (res.status === 404 || res.status === 422) {
      return { ok: false, code: "invalid_license", message: "License key is not active or cannot be activated." };
    }
    return { ok: false, code: "error", message: `Activation service failed (${res.status}).` };
  }

  async suspendLicense(licenseId: string): Promise<void> {
    if (!licenseId) return;
    const res = await fetch(
      `https://api.keygen.sh/v1/accounts/${this.accountId}/licenses/${licenseId}/actions/suspend`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.adminToken}`,
          Accept: "application/vnd.api+json",
        },
      },
    );
    if (!res.ok && res.status !== 404) {
      throw new Error(`Keygen license suspend failed (${res.status}).`);
    }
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

  async sendVerificationOtpEmail(input: {
    to: string;
    otp: string;
    purpose: ChallengePurpose;
    deviceName?: string;
  }): Promise<void> {
    const rendered = renderVerificationOtpEmail({
      otp: input.otp,
      purpose: input.purpose,
      deviceName: input.deviceName,
      replyToEmail: this.replyToEmail,
    });
    await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      customArgs: { purpose: input.purpose },
    });
    console.info(`[sendgrid] accepted otp purpose=${input.purpose}`);
  }

  async sendKeyReplacementEmail(input: {
    to: string;
    tier: PeachTierId;
    maxDevices: number;
    replacementKey: string;
    purchaseId: string;
  }): Promise<void> {
    const rendered = renderKeyReplacementEmail({
      tier: input.tier,
      maxDevices: input.maxDevices,
      replacementKey: input.replacementKey,
      purchaseId: input.purchaseId,
      replyToEmail: this.replyToEmail,
    });
    await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      customArgs: { purchaseId: input.purchaseId, event: "key_replaced" },
    });
    console.info(`[sendgrid] accepted key replacement purchaseId=${input.purchaseId}`);
  }

  async sendSecurityAlertEmail(input: {
    to: string;
    title: string;
    summary: string;
    purchaseId: string;
  }): Promise<void> {
    const rendered = renderSecurityAlertEmail({
      title: input.title,
      summary: input.summary,
      purchaseId: input.purchaseId,
      replyToEmail: this.replyToEmail,
    });
    await this.sendMessage({
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      customArgs: { purchaseId: input.purchaseId, event: "security_alert" },
    });
    console.info(`[sendgrid] accepted security alert purchaseId=${input.purchaseId}`);
  }
}
