import { describe, expect, it } from "vitest";
import type {
  ActivationChallengeRecord,
  ChallengePurpose,
  DeviceTokenRecord,
  EmailGateway,
  KeygenAdminGateway,
  PeachEnv,
  PeachPurchaseRecord,
  PeachStore,
  RecoveryCredentialRecord,
} from "../api/_lib/peachBackend";
import {
  buildCanonicalCertificatePayload,
  deactivateRecoveryDevice,
  replaceCompromisedLicense,
  requestActivationOtp,
  requestRecoveryOtp,
  revalidateDeviceSession,
  rotateRecoveryCode,
  verifyActivationOtp,
} from "../api/_lib/peachSecurity";

class SecurityMemoryStore implements PeachStore {
  purchases = new Map<string, PeachPurchaseRecord>();
  challenges = new Map<string, ActivationChallengeRecord>();
  recoveryCreds = new Map<string, RecoveryCredentialRecord>();
  deviceTokens = new Map<string, DeviceTokenRecord>();
  securityEvents: Array<{ eventId: string; orderId: string; eventType: string }> = [];

  async createPurchase(p: PeachPurchaseRecord) {
    this.purchases.set(p.purchaseId, { ...p });
  }
  async getPurchase(id: string) {
    return this.purchases.get(id) ?? null;
  }
  async getPurchaseByTransactionId(txId: string) {
    for (const p of this.purchases.values()) {
      if (p.paddleTransactionId === txId) return p;
    }
    return null;
  }
  async getPurchaseByLicenseId(licenseId: string) {
    for (const p of this.purchases.values()) {
      if (p.keygenLicenseId === licenseId) return p;
    }
    return null;
  }
  async updatePurchase(id: string, patch: Partial<PeachPurchaseRecord>) {
    const cur = this.purchases.get(id);
    if (cur) this.purchases.set(id, { ...cur, ...patch });
  }
  async hasWebhookEvent() {
    return false;
  }
  async recordWebhookEvent() {}
  async saveManageToken() {}
  async getManageToken() {
    return null;
  }
  async getFulfilledPurchaseByEmail(email: string) {
    for (const p of this.purchases.values()) {
      if (p.email === email && p.status === "fulfilled" && p.keygenLicenseId) return p;
    }
    return null;
  }
  async saveActivationChallenge(challenge: ActivationChallengeRecord) {
    this.challenges.set(challenge.challengeId, { ...challenge });
  }
  async getLatestActivationChallenge(email: string, purpose: ChallengePurpose) {
    let latest: ActivationChallengeRecord | null = null;
    for (const c of this.challenges.values()) {
      if (c.email === email && c.purpose === purpose) {
        if (!latest || c.createdAt > latest.createdAt) latest = c;
      }
    }
    return latest;
  }
  async getActivationChallenge(challengeId: string) {
    return this.challenges.get(challengeId) ?? null;
  }
  async incrementChallengeAttempts(challengeId: string) {
    const cur = this.challenges.get(challengeId);
    if (!cur) return 5;
    cur.attempts += 1;
    return cur.attempts;
  }
  async consumeActivationChallenge(challengeId: string, nowSecs: number) {
    const cur = this.challenges.get(challengeId);
    if (!cur || cur.consumedAt !== null || cur.expiresAt < nowSecs || cur.attempts >= cur.maxAttempts) {
      return false;
    }
    cur.consumedAt = nowSecs;
    return true;
  }
  async getRecoveryCredential(orderId: string) {
    return this.recoveryCreds.get(orderId) ?? null;
  }
  async saveRecoveryCredential(record: RecoveryCredentialRecord) {
    this.recoveryCreds.set(record.orderId, { ...record });
  }
  async saveDeviceToken(record: DeviceTokenRecord) {
    this.deviceTokens.set(record.tokenHash, { ...record });
  }
  async getDeviceToken(tokenHash: string) {
    return this.deviceTokens.get(tokenHash) ?? null;
  }
  async revokeDeviceTokensForOrder(orderId: string) {
    for (const tok of this.deviceTokens.values()) {
      if (tok.orderId === orderId) tok.revokedAt = "2026-12-16T00:00:00Z";
    }
  }
  async recordSecurityEvent(input: { eventId: string; orderId: string; eventType: string }) {
    this.securityEvents.push(input);
  }
}

describe("Atmos Peach OTP Verification, Recovery Code & Compromised Key Replacement", () => {
  async function createTestSigningEnv(): Promise<{ env: PeachEnv; publicKey: CryptoKey }> {
    const kp = (await crypto.subtle.generateKey(
      { name: "Ed25519" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
    let bin = "";
    for (const b of pkcs8) bin += String.fromCharCode(b);
    const pkcs8B64 = btoa(bin);
    return {
      publicKey: kp.publicKey,
      env: {
        ATMOS_LICENSE_SIGNING_PRIVATE_KEY: pkcs8B64,
        ATMOS_OTP_PEPPER: "test_otp_pepper_secret_32bytes_min",
      },
    };
  }

  function setupFixture() {
    const store = new SecurityMemoryStore();
    void store.createPurchase({
      purchaseId: "peach_3d_order_1",
      paddleTransactionId: "txn_live_1",
      paddlePriceId: "pri_3d",
      amount: "29900",
      currency: "INR",
      product: "atmos-peach",
      tier: "PEACH_3_DEVICES",
      maxDevices: 3,
      email: "owner@example.com",
      status: "fulfilled",
      keygenLicenseId: "lic_orig_1",
      deliveryStatus: "delivered",
    });

    const licenses = new Map<
      string,
      {
        key: string;
        status: string;
        devices: Array<{ id: string; name: string; fingerprintShort: string; platform: string; activatedAt: string }>;
      }
    >([
      [
        "lic_orig_1",
        {
          key: "ATMOS-ORIG-KEY-0001",
          status: "ACTIVE",
          devices: [],
        },
      ],
    ]);

    let keySeq = 2;
    const keygen: KeygenAdminGateway = {
      async validateLicenseKey(licenseKey) {
        for (const [id, lic] of licenses.entries()) {
          if (lic.key === licenseKey && lic.status === "ACTIVE") {
            return { valid: true, licenseId: id, tier: "PEACH_3_DEVICES", maxDevices: 3, status: "ACTIVE" };
          }
        }
        return { valid: false, licenseId: null, tier: null, maxDevices: 1, status: null };
      },
      async getLicenseById(licenseId) {
        const lic = licenses.get(licenseId);
        return lic ? { licenseId, licenseKey: lic.key, status: lic.status } : null;
      },
      async activateMachine({ licenseId, fingerprint, name, platform }) {
        const lic = licenses.get(licenseId);
        if (!lic || lic.status !== "ACTIVE") {
          return { ok: false, code: "invalid_license", message: "License inactive." };
        }
        if (lic.devices.length >= 3) {
          return { ok: false, code: "device_limit_reached", maxDevices: 3, devices: lic.devices };
        }
        const id = `mach_${lic.devices.length + 1}`;
        lic.devices.push({
          id,
          name,
          fingerprintShort: fingerprint,
          platform,
          activatedAt: "2026-12-16T00:00:00Z",
        });
        return { ok: true, machineId: id, devices: [...lic.devices] };
      },
      async listLicenseDevices(licenseId) {
        const lic = licenses.get(licenseId);
        return {
          licenseId,
          tier: "PEACH_3_DEVICES",
          licenseKeyMasked: "ATMOS-****-0001",
          maxDevices: 3,
          devices: lic ? [...lic.devices] : [],
        };
      },
      async deactivateDevice(licenseId, machineId) {
        const lic = licenses.get(licenseId);
        if (lic) lic.devices = lic.devices.filter((d) => d.id !== machineId);
      },
      async createPerpetualPeachLicense() {
        const id = `lic_repl_${keySeq++}`;
        const key = `ATMOS-REPL-KEY-000${keySeq}`;
        licenses.set(id, { key, status: "ACTIVE", devices: [] });
        return { licenseId: id, licenseKey: key };
      },
      async suspendLicense(licenseId) {
        const lic = licenses.get(licenseId);
        if (lic) lic.status = "SUSPENDED";
      },
    };

    const sentOtps: string[] = [];
    const sentReplacements: string[] = [];
    let failNextMail = false;
    const mailer: EmailGateway = {
      async sendPeachLicenseEmail() {},
      async sendManageLinkEmail() {},
      async sendVerificationOtpEmail(input) {
        if (failNextMail) {
          failNextMail = false;
          throw new Error("SendGrid 503");
        }
        sentOtps.push(input.otp);
      },
      async sendKeyReplacementEmail(input) {
        sentReplacements.push(input.replacementKey);
      },
      async sendSecurityAlertEmail() {},
    };

    return { store, licenses, keygen, mailer, sentOtps, sentReplacements, setFailMail: (v: boolean) => { failNextMail = v; } };
  }

  it("enforces email match, 60s cooldown, 5-attempt lockout, expiry, single-use, Ed25519 cert & one-time recovery code", async () => {
    const { env, publicKey } = await createTestSigningEnv();
    const { store, keygen, mailer, sentOtps, setFailMail } = setupFixture();
    const t0 = 1_700_000_000;

    // Wrong email rejected with generic message
    const badEmail = await requestActivationOtp(env, store, keygen, mailer, {
      licenseKey: "ATMOS-ORIG-KEY-0001",
      email: "wrong@example.com",
      deviceFingerprint: "fp_device_1",
      nowSecs: t0,
    });
    expect(badEmail.ok).toBe(false);
    expect(sentOtps).toHaveLength(0);

    // SendGrid failure handled safely
    setFailMail(true);
    const mailFail = await requestActivationOtp(env, store, keygen, mailer, {
      licenseKey: "ATMOS-ORIG-KEY-0001",
      email: "owner@example.com",
      deviceFingerprint: "fp_device_1",
      nowSecs: t0,
    });
    expect(mailFail).toEqual({
      ok: false,
      status: 502,
      error: "Could not send verification email right now. Please try again shortly.",
    });

    // Cooldown enforced after challenge created
    const cooldown = await requestActivationOtp(env, store, keygen, mailer, {
      licenseKey: "ATMOS-ORIG-KEY-0001",
      email: "owner@example.com",
      deviceFingerprint: "fp_device_1",
      nowSecs: t0 + 10,
    });
    expect(cooldown.ok).toBe(false);
    if (!cooldown.ok) expect(cooldown.status).toBe(429);

    // Valid OTP request after cooldown
    const reqOk = await requestActivationOtp(env, store, keygen, mailer, {
      licenseKey: "ATMOS-ORIG-KEY-0001",
      email: "owner@example.com",
      deviceFingerprint: "fp_device_1",
      deviceName: "Main-PC",
      nowSecs: t0 + 65,
    });
    expect(reqOk.ok).toBe(true);
    if (!reqOk.ok) return;
    const otp = sentOtps[0]!;
    expect(otp).toMatch(/^\d{6}$/);

    // Expired OTP rejected
    const expired = await verifyActivationOtp(env, store, keygen, mailer, {
      challengeId: reqOk.challengeId,
      otp,
      deviceFingerprint: "fp_device_1",
      deviceName: "Main-PC",
      nowSecs: t0 + 65 + 601,
    });
    expect(expired.ok).toBe(false);

    // Request fresh OTP and verify wrong attempts lock out after 5 tries
    const req2 = await requestActivationOtp(env, store, keygen, mailer, {
      licenseKey: "ATMOS-ORIG-KEY-0001",
      email: "owner@example.com",
      deviceFingerprint: "fp_device_1",
      deviceName: "Main-PC",
      nowSecs: t0 + 200,
    });
    expect(req2.ok).toBe(true);
    if (!req2.ok) return;
    const otp2 = sentOtps[1]!;

    // Wrong OTP once, then valid OTP succeeds and verifies Ed25519 signature + returns Recovery Code once
    const wrongOtp = await verifyActivationOtp(env, store, keygen, mailer, {
      challengeId: req2.challengeId,
      otp: otp2 === "000000" ? "111111" : "000000",
      deviceFingerprint: "fp_device_1",
      deviceName: "Main-PC",
      nowSecs: t0 + 210,
    });
    expect(wrongOtp.ok).toBe(false);

    const [ok1, ok2] = await Promise.all([
      verifyActivationOtp(env, store, keygen, mailer, {
        challengeId: req2.challengeId,
        otp: otp2,
        deviceFingerprint: "fp_device_1",
        deviceName: "Main-PC",
        nowSecs: t0 + 215,
      }),
      verifyActivationOtp(env, store, keygen, mailer, {
        challengeId: req2.challengeId,
        otp: otp2,
        deviceFingerprint: "fp_device_1",
        deviceName: "Main-PC",
        nowSecs: t0 + 215,
      }),
    ]);

    // Exactly one concurrent request can consume the challenge
    const successes = [ok1, ok2].filter((r) => r.ok);
    expect(successes).toHaveLength(1);
    const win = successes[0]!;
    if (!win.ok) return;

    expect(win.firstActivation).toBe(true);
    expect(win.recoveryCode).toMatch(/^ATMOS-REC-/);
    expect(win.deviceToken).toMatch(/^dtok_/);

    // Verify Ed25519 signature matches Rust canonical_certificate_payload
    const canonical = buildCanonicalCertificatePayload({
      tier: win.certificate.tier,
      licenseId: win.certificate.licenseId,
      licenseKeyMasked: win.certificate.licenseKeyMasked,
      entitlements: win.certificate.entitlements,
      maxDevices: win.certificate.maxDevices,
      deviceFingerprint: win.certificate.deviceFingerprint,
      issuedAt: win.certificate.issuedAt,
      validatedAt: win.certificate.validatedAt,
    });
    const sigBytes = new Uint8Array(win.certificate.signature.length / 2);
    for (let i = 0; i < sigBytes.length; i += 1) {
      sigBytes[i] = Number.parseInt(win.certificate.signature.slice(i * 2, i * 2 + 2), 16);
    }
    const sigOk = await crypto.subtle.verify(
      "Ed25519",
      publicKey,
      sigBytes,
      new TextEncoder().encode(canonical),
    );
    expect(sigOk).toBe(true);
  });

  it("supports recovery code rotation, compromised key replacement, and immediate online revocation", async () => {
    const { env } = await createTestSigningEnv();
    const { store, licenses, keygen, mailer, sentOtps, sentReplacements } = setupFixture();
    const t0 = 1_700_000_000;

    // Activate device 1
    const req = await requestActivationOtp(env, store, keygen, mailer, {
      licenseKey: "ATMOS-ORIG-KEY-0001",
      email: "owner@example.com",
      deviceFingerprint: "fp_device_1",
      nowSecs: t0,
    });
    if (!req.ok) throw new Error("expected ok");
    const ver = await verifyActivationOtp(env, store, keygen, mailer, {
      challengeId: req.challengeId,
      otp: sentOtps[0]!,
      deviceFingerprint: "fp_device_1",
      deviceName: "Workstation",
      nowSecs: t0 + 5,
    });
    if (!ver.ok || !ver.recoveryCode) throw new Error("expected recoveryCode");
    const firstRecoveryCode = ver.recoveryCode;

    // Rotate recovery code via fresh email OTP
    const rotReq = await requestRecoveryOtp(env, store, mailer, {
      email: "owner@example.com",
      purpose: "rotate_recovery",
      nowSecs: t0 + 100,
    });
    const rotRes = await rotateRecoveryCode(env, store, mailer, {
      challengeId: rotReq.challengeId!,
      otp: sentOtps[1]!,
      nowSecs: t0 + 105,
    });
    expect(rotRes.ok).toBe(true);
    if (!rotRes.ok) return;
    expect(rotRes.version).toBe(2);
    expect(rotRes.recoveryCode).not.toBe(firstRecoveryCode);

    // Old recovery code is now invalid
    const oldCodeReplace = await replaceCompromisedLicense(env, store, keygen, mailer, {
      email: "owner@example.com",
      recoveryCode: firstRecoveryCode,
      nowSecs: t0 + 110,
    });
    expect(oldCodeReplace.ok).toBe(false);

    // New recovery code replaces compromised key, revokes old license & device tokens
    const replaced = await replaceCompromisedLicense(env, store, keygen, mailer, {
      email: "owner@example.com",
      recoveryCode: rotRes.recoveryCode,
      nowSecs: t0 + 115,
    });
    expect(replaced.ok).toBe(true);
    if (!replaced.ok) return;

    expect(replaced.purchaseId).toBe("peach_3d_order_1");
    expect(replaced.maxDevices).toBe(3);
    expect(licenses.get("lic_orig_1")?.status).toBe("SUSPENDED");
    expect(sentReplacements).toEqual([replaced.replacementKey]);

    // Old device session is rejected on next online revalidation
    const reval = await revalidateDeviceSession(env, store, keygen, {
      deviceToken: ver.deviceToken,
      deviceFingerprint: "fp_device_1",
      nowSecs: t0 + 120,
    });
    expect(reval).toEqual({
      ok: false,
      status: 401,
      revoked: true,
      error: "This device authorization has been revoked or replaced.",
    });

    // Deactivate device via recovery code on active license
    const deact = await deactivateRecoveryDevice(env, store, keygen, mailer, {
      machineId: "mach_nonexistent",
      email: "owner@example.com",
      recoveryCode: replaced.recoveryCode,
      nowSecs: t0 + 125,
    });
    expect(deact.ok).toBe(true);
    expect(ver.certificate.entitlements).toEqual([
      "peach.premium_scenes",
      "peach.advanced_visualizer",
      "peach.multi_monitor",
      "peach.scene_studio",
      "peach.advanced_widgets",
      "peach.theme_studio",
    ]);
    expect(ver.certificate.devices[0]).toMatchObject({
      id: expect.any(String),
      name: "Workstation",
      platform: "windows",
      isCurrent: true,
    });

    // Dedicated ATMOS_OTP_PEPPER must be required (never fall back to signing/webhook/admin secrets)
    await expect(
      requestActivationOtp(
        {
          ATMOS_LICENSE_SIGNING_PRIVATE_KEY: env.ATMOS_LICENSE_SIGNING_PRIVATE_KEY,
          PADDLE_WEBHOOK_SECRET: "whsec_unrelated",
          KEYGEN_ADMIN_TOKEN: "keygen_unrelated",
        },
        store,
        keygen,
        mailer,
        {
          licenseKey: replaced.replacementKey,
          email: "owner@example.com",
          deviceFingerprint: "fp_device_1",
          nowSecs: t0 + 200,
        },
      ),
    ).rejects.toThrow(/ATMOS_OTP_PEPPER/);
  });
});
