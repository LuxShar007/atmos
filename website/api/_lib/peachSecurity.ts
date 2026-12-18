import {
  hmacSha256Hex,
  PEACH_TIERS,
  sha256Hex,
  type ActivationChallengeRecord,
  type ChallengePurpose,
  type CustomerDevice,
  type EmailGateway,
  type KeygenAdminGateway,
  type PeachEnv,
  type PeachPurchaseRecord,
  type PeachStore,
  type PeachTierId,
} from "./peachBackend.js";
import { isValidEmail } from "./vercelTypes.js";

export const OTP_EXPIRY_SECS = 600; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECS = 60;

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars -> 5 bits/char

export interface SignedDesktopCertificate {
  edition: "peach";
  tier: PeachTierId;
  licenseId: string;
  licenseKeyMasked: string;
  entitlements: string[];
  maxDevices: number;
  deviceFingerprint: string;
  issuedAt: number;
  validatedAt: number;
  devices: Array<{
    id: string;
    name: string;
    fingerprintShort: string;
    platform: string;
    isCurrent: boolean;
    activatedAt: string;
  }>;
  signature: string;
}

export function maskLicenseKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 10) return "ATMOS-****";
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function generateSixDigitOtp(): string {
  // Rejection sampling in [0, 1_000_000) to avoid modulo bias
  const limit = 4_294_000_000;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    const val = buf[0]!;
    if (val < limit) {
      return String(val % 1_000_000).padStart(6, "0");
    }
  }
}

export function generateRecoveryCode(): string {
  // 52 Base32 characters = 260 bits (> 256 bits) of CSPRNG entropy, grouped 13x4
  const bytes = new Uint8Array(52);
  crypto.getRandomValues(bytes);
  const chars: string[] = [];
  for (let i = 0; i < 52; i += 1) {
    chars.push(RECOVERY_ALPHABET[bytes[i]! % 32]!);
  }
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += 4) {
    groups.push(chars.slice(i, i + 4).join(""));
  }
  return `ATMOS-REC-${groups.join("-")}`;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getOtpPepper(env: PeachEnv): string {
  const pepper = env.ATMOS_OTP_PEPPER?.trim() ?? "";
  if (!pepper) {
    throw new Error("ATMOS_OTP_PEPPER is not configured on the server.");
  }
  return pepper;
}

export async function hashSecretWithPepper(
  env: PeachEnv,
  scope: string,
  secret: string,
): Promise<string> {
  return hmacSha256Hex(getOtpPepper(env), `${scope}|${secret}`);
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function importEd25519PrivateKey(raw: string): Promise<CryptoKey> {
  const clean = raw.trim();
  let pkcs8: Uint8Array | null = null;

  if (clean.startsWith("-----BEGIN")) {
    const body = clean
      .replace(/-----BEGIN [^-]+-----/g, "")
      .replace(/-----END [^-]+-----/g, "")
      .replace(/\s+/g, "");
    pkcs8 = base64ToBytes(body);
  } else {
    let seed: Uint8Array | null = null;
    if (/^[0-9a-fA-F]{64}$/.test(clean)) {
      seed = hexToBytes(clean);
    } else {
      try {
        const b64 = base64ToBytes(clean);
        if (b64.length === 32) {
          seed = b64;
        } else if (b64.length === 48) {
          pkcs8 = b64;
        }
      } catch {
        seed = null;
      }
    }
    if (!pkcs8 && seed && seed.length === 32) {
      const pkcs8Header = hexToBytes("302e020100300506032b657004220420");
      pkcs8 = new Uint8Array(pkcs8Header.length + seed.length);
      pkcs8.set(pkcs8Header, 0);
      pkcs8.set(seed, pkcs8Header.length);
    }
  }

  if (!pkcs8) {
    throw new Error(
      "Invalid ATMOS_LICENSE_SIGNING_PRIVATE_KEY format (expected 32-byte Ed25519 seed or PKCS8 PEM).",
    );
  }

  return crypto.subtle.importKey(
    "pkcs8",
    pkcs8.buffer.slice(pkcs8.byteOffset, pkcs8.byteOffset + pkcs8.byteLength) as ArrayBuffer,
    { name: "Ed25519" },
    false,
    ["sign"],
  );
}

export function buildCanonicalCertificatePayload(input: {
  tier: PeachTierId;
  licenseId: string;
  licenseKeyMasked: string;
  entitlements: string[];
  maxDevices: number;
  deviceFingerprint: string;
  issuedAt: number;
  validatedAt: number;
}): string {
  return [
    "atmos-peach-cert-v2",
    input.tier,
    input.licenseId,
    input.licenseKeyMasked,
    input.entitlements.join(","),
    String(input.maxDevices),
    input.deviceFingerprint,
    String(input.issuedAt),
    String(input.validatedAt),
  ].join("|");
}

const ALL_PEACH_ENTITLEMENTS = [
  "peach.premium_scenes",
  "peach.advanced_visualizer",
  "peach.multi_monitor",
  "peach.scene_studio",
  "peach.advanced_widgets",
  "peach.theme_studio",
];

export async function issueSignedDesktopCertificate(
  env: PeachEnv,
  input: {
    tier: PeachTierId;
    licenseId: string;
    licenseKeyMasked: string;
    maxDevices: number;
    deviceFingerprint: string;
    devices: CustomerDevice[];
    issuedAt?: number;
    nowSecs?: number;
  },
): Promise<SignedDesktopCertificate> {
  const privRaw = env.ATMOS_LICENSE_SIGNING_PRIVATE_KEY?.trim();
  if (!privRaw) {
    throw new Error("ATMOS_LICENSE_SIGNING_PRIVATE_KEY is not configured on the server.");
  }
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);
  const issuedAt = input.issuedAt ?? now;
  const payloadStr = buildCanonicalCertificatePayload({
    tier: input.tier,
    licenseId: input.licenseId,
    licenseKeyMasked: input.licenseKeyMasked,
    entitlements: ALL_PEACH_ENTITLEMENTS,
    maxDevices: input.maxDevices,
    deviceFingerprint: input.deviceFingerprint,
    issuedAt,
    validatedAt: now,
  });
  const privKey = await importEd25519PrivateKey(privRaw);
  const sigBuf = await crypto.subtle.sign(
    "Ed25519",
    privKey,
    new TextEncoder().encode(payloadStr),
  );
  const sigHex = bytesToHex(new Uint8Array(sigBuf));
  const currentFpHash = await sha256Hex(input.deviceFingerprint);

  return {
    edition: "peach",
    tier: input.tier,
    licenseId: input.licenseId,
    licenseKeyMasked: input.licenseKeyMasked,
    entitlements: [...ALL_PEACH_ENTITLEMENTS],
    maxDevices: input.maxDevices,
    deviceFingerprint: input.deviceFingerprint,
    issuedAt,
    validatedAt: now,
    devices: input.devices.map((d) => ({
      id: d.id,
      name: d.name,
      fingerprintShort: d.fingerprintShort,
      platform: d.platform,
      isCurrent:
        d.fingerprintShort === currentFpHash ||
        d.fingerprintShort === input.deviceFingerprint ||
        d.fingerprintShort === input.deviceFingerprint.slice(0, 12) ||
        d.fingerprintShort.startsWith(currentFpHash.slice(0, 12)),
      activatedAt: d.activatedAt,
    })),
    signature: sigHex,
  };
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${prefix}_${hex}`;
}

export async function requestActivationOtp(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  mailer: EmailGateway,
  input: {
    licenseKey: string;
    email: string;
    deviceFingerprint: string;
    deviceName?: string;
    nowSecs?: number;
  },
): Promise<
  | { ok: true; challengeId: string; expiresInSecs: number; cooldownSecs: number }
  | { ok: false; status: number; error: string }
> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanKey = input.licenseKey.trim();
  const fingerprint = input.deviceFingerprint.trim();
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);

  if (!isValidEmail(cleanEmail) || cleanKey.length < 8 || fingerprint.length < 8) {
    return {
      ok: false,
      status: 400,
      error: "Enter a valid Atmos Peach license key and purchase email address.",
    };
  }
  if (!store.saveActivationChallenge || !store.getLatestActivationChallenge || !store.getPurchaseByLicenseId) {
    return { ok: false, status: 503, error: "Verification storage is not configured." };
  }
  if (!keygen.validateLicenseKey || !mailer.sendVerificationOtpEmail) {
    return { ok: false, status: 503, error: "Verification services are not configured." };
  }

  const latest = await store.getLatestActivationChallenge(cleanEmail, "activate");
  if (latest && now - latest.createdAt < OTP_RESEND_COOLDOWN_SECS) {
    const waitSecs = OTP_RESEND_COOLDOWN_SECS - (now - latest.createdAt);
    return {
      ok: false,
      status: 429,
      error: `Please wait ${waitSecs} seconds before requesting another verification code.`,
    };
  }

  const validation = await keygen.validateLicenseKey(cleanKey);
  if (!validation.valid || !validation.licenseId) {
    return {
      ok: false,
      status: 400,
      error: "Unable to verify that license key and purchase email. Check both and try again.",
    };
  }

  const purchase = await store.getPurchaseByLicenseId(validation.licenseId);
  if (
    !purchase ||
    purchase.status !== "fulfilled" ||
    purchase.email.trim().toLowerCase() !== cleanEmail
  ) {
    return {
      ok: false,
      status: 400,
      error: "Unable to verify that license key and purchase email. Check both and try again.",
    };
  }

  const otp = generateSixDigitOtp();
  const challengeId = randomId("chg");
  const otpHash = await hashSecretWithPepper(
    env,
    `otp|activate|${challengeId}|${purchase.purchaseId}|${cleanEmail}|${fingerprint}`,
    otp,
  );

  await store.saveActivationChallenge({
    challengeId,
    purpose: "activate",
    orderId: purchase.purchaseId,
    keygenLicenseId: validation.licenseId,
    email: cleanEmail,
    deviceFingerprint: fingerprint,
    otpHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt: now + OTP_EXPIRY_SECS,
    consumedAt: null,
    createdAt: now,
  });

  try {
    await mailer.sendVerificationOtpEmail({
      to: cleanEmail,
      otp,
      purpose: "activate",
      deviceName: input.deviceName,
    });
  } catch {
    return {
      ok: false,
      status: 502,
      error: "Could not send verification email right now. Please try again shortly.",
    };
  }

  return {
    ok: true,
    challengeId,
    expiresInSecs: OTP_EXPIRY_SECS,
    cooldownSecs: OTP_RESEND_COOLDOWN_SECS,
  };
}

async function verifyAndConsumeOtpChallenge(
  env: PeachEnv,
  store: PeachStore,
  input: {
    challengeId: string;
    otp: string;
    expectedPurposes: ChallengePurpose[];
    deviceFingerprint: string;
    nowSecs?: number;
  },
): Promise<
  | { ok: true; challenge: ActivationChallengeRecord; purchase: PeachPurchaseRecord }
  | { ok: false; status: number; error: string }
> {
  const cleanOtp = input.otp.trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, error: "Enter the 6-digit verification code from your email." };
  }
  if (
    !store.getActivationChallenge ||
    !store.incrementChallengeAttempts ||
    !store.consumeActivationChallenge
  ) {
    return { ok: false, status: 503, error: "Verification storage is not configured." };
  }

  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);
  const challenge = await store.getActivationChallenge(input.challengeId.trim());
  if (!challenge || !input.expectedPurposes.includes(challenge.purpose)) {
    return { ok: false, status: 401, error: "Invalid or expired verification code." };
  }
  if (challenge.consumedAt !== null) {
    return { ok: false, status: 401, error: "This verification code has already been used." };
  }
  if (now > challenge.expiresAt) {
    return { ok: false, status: 401, error: "This verification code has expired. Request a new code." };
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect attempts. Request a new verification code.",
    };
  }
  if (
    challenge.purpose === "activate" &&
    challenge.deviceFingerprint !== input.deviceFingerprint.trim()
  ) {
    return {
      ok: false,
      status: 401,
      error: "Verification code is bound to a different device session.",
    };
  }

  const expectedHash = await hashSecretWithPepper(
    env,
    `otp|${challenge.purpose}|${challenge.challengeId}|${challenge.orderId}|${challenge.email}|${challenge.deviceFingerprint}`,
    cleanOtp,
  );
  if (!timingSafeEqualHex(challenge.otpHash, expectedHash)) {
    const nextAttempts = await store.incrementChallengeAttempts(challenge.challengeId);
    const remaining = Math.max(0, challenge.maxAttempts - nextAttempts);
    return {
      ok: false,
      status: 401,
      error:
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect attempts. Request a new verification code.",
    };
  }

  const consumed = await store.consumeActivationChallenge(challenge.challengeId, now);
  if (!consumed) {
    return { ok: false, status: 409, error: "This verification code has already been used." };
  }

  const purchase = await store.getPurchase(challenge.orderId);
  if (!purchase || purchase.status !== "fulfilled" || !purchase.keygenLicenseId) {
    return { ok: false, status: 404, error: "Associated fulfilled purchase was not found." };
  }

  return { ok: true, challenge, purchase };
}

export async function verifyActivationOtp(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  mailer: EmailGateway | null,
  input: {
    challengeId: string;
    otp: string;
    deviceFingerprint: string;
    deviceName: string;
    platform?: string;
    nowSecs?: number;
  },
): Promise<
  | {
      ok: true;
      certificate: SignedDesktopCertificate;
      deviceToken: string;
      recoveryCode: string | null;
      firstActivation: boolean;
    }
  | {
      ok: false;
      status: number;
      code?: "device_limit_reached";
      maxDevices?: number;
      devices?: CustomerDevice[];
      error: string;
    }
> {
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);
  const fingerprint = input.deviceFingerprint.trim();
  const deviceName = input.deviceName.trim() || "Windows PC";
  const platform = input.platform?.trim() || "windows";

  if (!keygen.activateMachine || !store.saveDeviceToken) {
    return { ok: false, status: 503, error: "Activation service is not configured." };
  }

  const verified = await verifyAndConsumeOtpChallenge(env, store, {
    challengeId: input.challengeId,
    otp: input.otp,
    expectedPurposes: ["activate"],
    deviceFingerprint: fingerprint,
    nowSecs: now,
  });
  if (!verified.ok) {
    return verified;
  }

  const { purchase } = verified;
  const licenseId = purchase.keygenLicenseId!;
  const activation = await keygen.activateMachine({
    licenseId,
    fingerprint,
    name: deviceName,
    platform,
  });

  if (!activation.ok) {
    if (activation.code === "device_limit_reached") {
      return {
        ok: false,
        status: 409,
        code: "device_limit_reached",
        maxDevices: activation.maxDevices,
        devices: activation.devices,
        error: `This Atmos Peach license is already activated on ${activation.devices.length} of ${activation.maxDevices} Windows devices. Deactivate an old device to continue.`,
      };
    }
    return { ok: false, status: 400, error: activation.message };
  }

  let licenseKeyMasked = `PEACH-${purchase.maxDevices}D`;
  if (keygen.getLicenseById) {
    const lic = await keygen.getLicenseById(licenseId);
    if (lic?.licenseKey) {
      licenseKeyMasked = maskLicenseKey(lic.licenseKey);
    }
  }

  const certificate = await issueSignedDesktopCertificate(env, {
    tier: purchase.tier,
    licenseId,
    licenseKeyMasked,
    maxDevices: purchase.maxDevices,
    deviceFingerprint: fingerprint,
    devices: activation.devices,
    issuedAt: now,
    nowSecs: now,
  });

  const deviceToken = randomId("dtok");
  const deviceTokenHash = await sha256Hex(deviceToken);
  await store.saveDeviceToken({
    tokenHash: deviceTokenHash,
    orderId: purchase.purchaseId,
    keygenLicenseId: licenseId,
    deviceFingerprint: fingerprint,
    revokedAt: null,
  });

  let recoveryCode: string | null = null;
  let firstActivation = false;
  if (store.getRecoveryCredential && store.saveRecoveryCredential) {
    const existingRecovery = await store.getRecoveryCredential(purchase.purchaseId);
    if (!existingRecovery) {
      firstActivation = true;
      recoveryCode = generateRecoveryCode();
      const recoveryHash = await hashSecretWithPepper(env, `recovery|${purchase.purchaseId}`, recoveryCode);
      await store.saveRecoveryCredential({
        orderId: purchase.purchaseId,
        keygenLicenseId: licenseId,
        recoveryHash,
        version: 1,
      });
      await store.recordSecurityEvent?.({
        eventId: randomId("sec"),
        orderId: purchase.purchaseId,
        eventType: "recovery_code_issued",
        metadataJson: JSON.stringify({ version: 1 }),
      });
    }
  }

  await store.recordSecurityEvent?.({
    eventId: randomId("sec"),
    orderId: purchase.purchaseId,
    eventType: "activation_verified",
    metadataJson: JSON.stringify({ deviceName, platform }),
  });

  if (mailer?.sendSecurityAlertEmail) {
    try {
      await mailer.sendSecurityAlertEmail({
        to: purchase.email,
        title: "New Windows Device Activated",
        summary: `Atmos Peach (${PEACH_TIERS[purchase.tier].label}) was verified and activated on "${deviceName}".`,
        purchaseId: purchase.purchaseId,
      });
    } catch {
      // Non-fatal notification
    }
  }

  return {
    ok: true,
    certificate,
    deviceToken,
    recoveryCode,
    firstActivation,
  };
}

export async function revalidateDeviceSession(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  input: {
    deviceToken: string;
    deviceFingerprint: string;
    nowSecs?: number;
  },
): Promise<
  | { ok: true; certificate: SignedDesktopCertificate }
  | { ok: false; status: number; revoked: boolean; error: string }
> {
  const token = input.deviceToken.trim();
  const fingerprint = input.deviceFingerprint.trim();
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);
  if (!token || !fingerprint || !store.getDeviceToken) {
    return { ok: false, status: 401, revoked: false, error: "Invalid device revalidation request." };
  }

  const tokenHash = await sha256Hex(token);
  const record = await store.getDeviceToken(tokenHash);
  if (!record || record.revokedAt !== null || record.deviceFingerprint !== fingerprint) {
    return {
      ok: false,
      status: 401,
      revoked: true,
      error: "This device authorization has been revoked or replaced.",
    };
  }

  const purchase = await store.getPurchase(record.orderId);
  if (
    !purchase ||
    purchase.status !== "fulfilled" ||
    purchase.keygenLicenseId !== record.keygenLicenseId
  ) {
    return {
      ok: false,
      status: 401,
      revoked: true,
      error: "This license has been replaced or revoked.",
    };
  }

  if (!keygen.getLicenseById) {
    return { ok: false, status: 503, revoked: false, error: "License provider unavailable." };
  }
  const lic = await keygen.getLicenseById(record.keygenLicenseId);
  if (!lic || (lic.status && lic.status.toUpperCase() !== "ACTIVE")) {
    return {
      ok: false,
      status: 401,
      revoked: true,
      error: "This license key is suspended or revoked.",
    };
  }

  const summary = await keygen.listLicenseDevices(record.keygenLicenseId);
  const currentFpHash = await sha256Hex(fingerprint);
  const stillRegistered = summary.devices.some(
    (d) =>
      d.fingerprintShort === currentFpHash ||
      d.fingerprintShort === fingerprint ||
      d.fingerprintShort.startsWith(currentFpHash.slice(0, 12)),
  );
  if (!stillRegistered) {
    return {
      ok: false,
      status: 401,
      revoked: true,
      error: "This device was deactivated from your Atmos Peach license.",
    };
  }

  const certificate = await issueSignedDesktopCertificate(env, {
    tier: purchase.tier,
    licenseId: record.keygenLicenseId,
    licenseKeyMasked: maskLicenseKey(lic.licenseKey),
    maxDevices: purchase.maxDevices,
    deviceFingerprint: fingerprint,
    devices: summary.devices,
    nowSecs: now,
  });

  return { ok: true, certificate };
}

export async function requestRecoveryOtp(
  env: PeachEnv,
  store: PeachStore,
  mailer: EmailGateway,
  input: {
    email: string;
    purpose: "recover_key" | "rotate_recovery";
    nowSecs?: number;
  },
): Promise<{ ok: true; challengeId: string | null; expiresInSecs: number; cooldownSecs: number }> {
  const cleanEmail = input.email.trim().toLowerCase();
  const now = input.nowSecs ?? Math.floor(Date.now() / 1000);

  if (
    !isValidEmail(cleanEmail) ||
    !store.saveActivationChallenge ||
    !store.getLatestActivationChallenge ||
    !mailer.sendVerificationOtpEmail
  ) {
    return {
      ok: true,
      challengeId: null,
      expiresInSecs: OTP_EXPIRY_SECS,
      cooldownSecs: OTP_RESEND_COOLDOWN_SECS,
    };
  }

  const latest = await store.getLatestActivationChallenge(cleanEmail, input.purpose);
  if (latest && now - latest.createdAt < OTP_RESEND_COOLDOWN_SECS) {
    throw new Error(
      `Please wait ${OTP_RESEND_COOLDOWN_SECS - (now - latest.createdAt)} seconds before requesting another code.`,
    );
  }

  const purchase = await store.getFulfilledPurchaseByEmail(cleanEmail);
  if (!purchase || !purchase.keygenLicenseId) {
    // Generic response to prevent email enumeration
    return {
      ok: true,
      challengeId: null,
      expiresInSecs: OTP_EXPIRY_SECS,
      cooldownSecs: OTP_RESEND_COOLDOWN_SECS,
    };
  }

  const otp = generateSixDigitOtp();
  const challengeId = randomId("chg");
  const otpHash = await hashSecretWithPepper(
    env,
    `otp|${input.purpose}|${challengeId}|${purchase.purchaseId}|${cleanEmail}|web`,
    otp,
  );

  await store.saveActivationChallenge({
    challengeId,
    purpose: input.purpose,
    orderId: purchase.purchaseId,
    keygenLicenseId: purchase.keygenLicenseId,
    email: cleanEmail,
    deviceFingerprint: "web",
    otpHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt: now + OTP_EXPIRY_SECS,
    consumedAt: null,
    createdAt: now,
  });

  await mailer.sendVerificationOtpEmail({
    to: cleanEmail,
    otp,
    purpose: input.purpose,
  });

  return {
    ok: true,
    challengeId,
    expiresInSecs: OTP_EXPIRY_SECS,
    cooldownSecs: OTP_RESEND_COOLDOWN_SECS,
  };
}

async function authenticateRecoveryRequest(
  env: PeachEnv,
  store: PeachStore,
  input: {
    email?: string;
    challengeId?: string;
    otp?: string;
    recoveryCode?: string;
    expectedOtpPurposes?: ChallengePurpose[];
    nowSecs?: number;
  },
): Promise<
  | { ok: true; purchase: PeachPurchaseRecord; method: "otp" | "recovery_code" }
  | { ok: false; status: number; error: string }
> {
  if (input.challengeId && input.otp) {
    const verified = await verifyAndConsumeOtpChallenge(env, store, {
      challengeId: input.challengeId,
      otp: input.otp,
      expectedPurposes: input.expectedOtpPurposes ?? ["recover_key"],
      deviceFingerprint: "web",
      nowSecs: input.nowSecs,
    });
    if (!verified.ok) return verified;
    return { ok: true, purchase: verified.purchase, method: "otp" };
  }

  const cleanEmail = (input.email ?? "").trim().toLowerCase();
  const cleanRecovery = normalizeRecoveryCode(input.recoveryCode ?? "");
  if (!isValidEmail(cleanEmail) || !cleanRecovery.startsWith("ATMOS-REC-")) {
    return {
      ok: false,
      status: 401,
      error: "Provide a valid email + 6-digit OTP or your Atmos Recovery Code.",
    };
  }

  const purchase = await store.getFulfilledPurchaseByEmail(cleanEmail);
  if (!purchase || !purchase.keygenLicenseId || !store.getRecoveryCredential) {
    return { ok: false, status: 401, error: "Invalid email or Atmos Recovery Code." };
  }
  const cred = await store.getRecoveryCredential(purchase.purchaseId);
  if (!cred) {
    return { ok: false, status: 401, error: "No Atmos Recovery Code is active for this purchase." };
  }
  const expectedHash = await hashSecretWithPepper(
    env,
    `recovery|${purchase.purchaseId}`,
    cleanRecovery,
  );
  if (!timingSafeEqualHex(cred.recoveryHash, expectedHash)) {
    return { ok: false, status: 401, error: "Invalid email or Atmos Recovery Code." };
  }
  return { ok: true, purchase, method: "recovery_code" };
}

export async function inspectRecoveryTarget(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  input: {
    email?: string;
    challengeId?: string;
    otp?: string;
    recoveryCode?: string;
    nowSecs?: number;
  },
) {
  const auth = await authenticateRecoveryRequest(env, store, input);
  if (!auth.ok) return auth;
  const { purchase } = auth;
  const summary = await keygen.listLicenseDevices(purchase.keygenLicenseId!);
  return {
    ok: true as const,
    purchaseId: purchase.purchaseId,
    email: purchase.email,
    tier: purchase.tier,
    maxDevices: purchase.maxDevices,
    license: summary,
  };
}

export async function replaceCompromisedLicense(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  mailer: EmailGateway | null,
  input: {
    email?: string;
    challengeId?: string;
    otp?: string;
    recoveryCode?: string;
    nowSecs?: number;
  },
): Promise<
  | {
      ok: true;
      purchaseId: string;
      tier: PeachTierId;
      maxDevices: number;
      replacementKey: string;
      recoveryCode: string;
    }
  | { ok: false; status: number; error: string }
> {
  const auth = await authenticateRecoveryRequest(env, store, {
    ...input,
    expectedOtpPurposes: ["recover_key"],
  });
  if (!auth.ok) return auth;

  const { purchase } = auth;
  const oldLicenseId = purchase.keygenLicenseId;
  if (!oldLicenseId) {
    return { ok: false, status: 404, error: "No active license found for this purchase." };
  }

  // Create replacement perpetual license under the same tier, purchaseId, and transactionId
  const replacement = await keygen.createPerpetualPeachLicense({
    email: purchase.email,
    tier: purchase.tier,
    maxDevices: purchase.maxDevices,
    purchaseId: purchase.purchaseId,
    transactionId: purchase.paddleTransactionId ?? purchase.purchaseId,
  });

  // Revoke/suspend the compromised Keygen license so it cannot register new devices or pass revalidation
  await keygen.suspendLicense?.(oldLicenseId);

  await store.updatePurchase(purchase.purchaseId, {
    keygenLicenseId: replacement.licenseId,
  });
  await store.revokeDeviceTokensForOrder?.(purchase.purchaseId);

  const newRecoveryCode = generateRecoveryCode();
  if (store.saveRecoveryCredential && store.getRecoveryCredential) {
    const prev = await store.getRecoveryCredential(purchase.purchaseId);
    const recoveryHash = await hashSecretWithPepper(
      env,
      `recovery|${purchase.purchaseId}`,
      newRecoveryCode,
    );
    await store.saveRecoveryCredential({
      orderId: purchase.purchaseId,
      keygenLicenseId: replacement.licenseId,
      recoveryHash,
      version: (prev?.version ?? 0) + 1,
    });
  }

  await store.recordSecurityEvent?.({
    eventId: randomId("sec"),
    orderId: purchase.purchaseId,
    eventType: "key_replaced",
    metadataJson: JSON.stringify({ method: auth.method }),
  });

  if (mailer?.sendKeyReplacementEmail) {
    await mailer.sendKeyReplacementEmail({
      to: purchase.email,
      tier: purchase.tier,
      maxDevices: purchase.maxDevices,
      replacementKey: replacement.licenseKey,
      purchaseId: purchase.purchaseId,
    });
  }

  return {
    ok: true,
    purchaseId: purchase.purchaseId,
    tier: purchase.tier,
    maxDevices: purchase.maxDevices,
    replacementKey: replacement.licenseKey,
    recoveryCode: newRecoveryCode,
  };
}

export async function rotateRecoveryCode(
  env: PeachEnv,
  store: PeachStore,
  mailer: EmailGateway | null,
  input: {
    challengeId: string;
    otp: string;
    nowSecs?: number;
  },
): Promise<
  | { ok: true; purchaseId: string; recoveryCode: string; version: number }
  | { ok: false; status: number; error: string }
> {
  const verified = await verifyAndConsumeOtpChallenge(env, store, {
    challengeId: input.challengeId,
    otp: input.otp,
    expectedPurposes: ["rotate_recovery"],
    deviceFingerprint: "web",
    nowSecs: input.nowSecs,
  });
  if (!verified.ok) return verified;

  const { purchase } = verified;
  if (!store.saveRecoveryCredential || !store.getRecoveryCredential) {
    return { ok: false, status: 503, error: "Recovery credential storage is not configured." };
  }
  const prev = await store.getRecoveryCredential(purchase.purchaseId);
  const nextVersion = (prev?.version ?? 0) + 1;
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashSecretWithPepper(
    env,
    `recovery|${purchase.purchaseId}`,
    recoveryCode,
  );

  await store.saveRecoveryCredential({
    orderId: purchase.purchaseId,
    keygenLicenseId: purchase.keygenLicenseId!,
    recoveryHash,
    version: nextVersion,
  });

  await store.recordSecurityEvent?.({
    eventId: randomId("sec"),
    orderId: purchase.purchaseId,
    eventType: "recovery_code_rotated",
    metadataJson: JSON.stringify({ version: nextVersion }),
  });

  if (mailer?.sendSecurityAlertEmail) {
    try {
      await mailer.sendSecurityAlertEmail({
        to: purchase.email,
        title: "Atmos Peach Recovery Code Rotated",
        summary:
          "A new Atmos Peach Recovery Code was generated for your license. Your previous Recovery Code is now invalid.",
        purchaseId: purchase.purchaseId,
      });
    } catch {
      // Non-fatal
    }
  }

  return {
    ok: true,
    purchaseId: purchase.purchaseId,
    recoveryCode,
    version: nextVersion,
  };
}

export async function deactivateRecoveryDevice(
  env: PeachEnv,
  store: PeachStore,
  keygen: KeygenAdminGateway,
  mailer: EmailGateway | null,
  input: {
    machineId: string;
    email?: string;
    challengeId?: string;
    otp?: string;
    recoveryCode?: string;
    nowSecs?: number;
  },
) {
  const auth = await authenticateRecoveryRequest(env, store, input);
  if (!auth.ok) return auth;
  const { purchase } = auth;
  await keygen.deactivateDevice(purchase.keygenLicenseId!, input.machineId);
  await store.recordSecurityEvent?.({
    eventId: randomId("sec"),
    orderId: purchase.purchaseId,
    eventType: "device_deactivated",
    metadataJson: JSON.stringify({ machineId: input.machineId }),
  });
  if (mailer?.sendSecurityAlertEmail) {
    try {
      await mailer.sendSecurityAlertEmail({
        to: purchase.email,
        title: "Device Deactivated",
        summary: "A Windows device was deactivated from your Atmos Peach license.",
        purchaseId: purchase.purchaseId,
      });
    } catch {
      // Non-fatal
    }
  }
  const license = await keygen.listLicenseDevices(purchase.keygenLicenseId!);
  return { ok: true as const, license };
}
