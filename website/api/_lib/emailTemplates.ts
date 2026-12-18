import { PEACH_TIERS, type PeachTierId } from "./peachBackend.js";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapAtmosEmailShell(input: {
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  replyToEmail: string;
}): string {
  const eyebrow = escapeHtml(input.eyebrow);
  const heading = escapeHtml(input.heading);
  const replyTo = escapeHtml(input.replyToEmail);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#07060c;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07060c;background-image:repeating-radial-gradient(circle at 85% 15%,rgba(223,119,238,0.13) 0px,rgba(223,119,238,0.13) 1px,transparent 1px,transparent 22px),repeating-radial-gradient(circle at 12% 88%,rgba(128,101,255,0.12) 0px,rgba(128,101,255,0.12) 1px,transparent 1px,transparent 26px);padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#0d0b16;border:1px solid rgba(213,202,255,0.18);border-radius:20px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,0.75);">
            <tr>
              <td style="padding:26px 28px 22px;border-bottom:1px solid rgba(255,255,255,0.09);background-color:#120f1f;background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0.045) 0px,rgba(255,255,255,0.045) 1px,transparent 1px,transparent 9px),radial-gradient(circle at 18% 20%,rgba(253,136,153,0.22),transparent 52%),radial-gradient(circle at 84% 30%,rgba(128,101,255,0.26),transparent 58%);">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <div style="font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#d5caff;">${eyebrow}</div>
                      <div style="margin-top:8px;font-size:30px;line-height:1;font-weight:900;letter-spacing:0.1em;text-transform:uppercase;color:#fd8899;background:linear-gradient(180deg,#fd8899 0%,#d42180 55%,#8e3b91 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">PEACH</div>
                      <h1 style="margin:10px 0 0;font-size:21px;line-height:1.3;font-weight:600;color:#ffffff;">${heading}</h1>
                    </td>
                    <td align="right" style="width:72px;vertical-align:middle;">
                      <div style="display:inline-block;padding:10px;border-radius:16px;border:1px solid rgba(213,202,255,0.25);background-color:#0b0914;background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0.08) 0px,rgba(255,255,255,0.08) 2px,transparent 2px,transparent 7px);">
                        <img src="https://a5mos.studio/atmos-icon.png" alt="Atmos" width="42" height="42" style="display:block;border:0;border-radius:8px;" />
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px;font-size:14px;line-height:1.65;color:#d4d4dc;">
                ${input.bodyHtml}
                <div style="margin-top:22px;padding-top:18px;border-top:1px solid rgba(255,255,255,0.08);">
                  <a href="https://a5mos.studio/peach" style="display:inline-block;padding:10px 18px;border-radius:999px;border:1px solid rgba(213,202,255,0.3);background-color:#6848f5;color:#ffffff;font-size:12px;font-weight:600;text-decoration:none;letter-spacing:0.02em;">Open Interactive Atmos Peach →</a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;border-top:1px solid rgba(255,255,255,0.08);background-color:#090811;font-size:12px;line-height:1.5;color:#8e8ea0;">
                <div>A5mos Studio (India) · Atmos for Windows</div>
                <div style="margin-top:4px;">Need help? Reply to <a href="mailto:${replyTo}" style="color:#b8a9ff;text-decoration:none;">${replyTo}</a> · <a href="mailto:${replyTo}?subject=Unsubscribe%20Atmos%20Emails" style="color:#b8a9ff;text-decoration:none;">Unsubscribe from non-essential emails</a>.</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function renderPeachLicenseEmail(input: {
  tier: PeachTierId;
  maxDevices: number;
  licenseKey: string;
  purchaseId: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const meta = PEACH_TIERS[input.tier];
  const subject = `Your ${meta.label} License Key`;
  const text = [
    `Thank you for purchasing ${meta.label} (Lifetime license · ${meta.subtitle}).`,
    "",
    `Tier: ${meta.label} (${input.maxDevices} active Windows ${input.maxDevices === 1 ? "PC" : "PCs"})`,
    `Purchase Reference: ${input.purchaseId}`,
    `License Key: ${input.licenseKey}`,
    "",
    "How to activate Atmos Peach on Windows:",
    "1. Open Atmos and go to Settings -> License.",
    "2. Paste your license key above and click Activate.",
    "3. Keep this email for future device transfers.",
    "",
    `Support: ${input.replyToEmail}`,
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;">Thank you for upgrading to <strong style="color:#ffffff;">${escapeHtml(meta.label)}</strong>. Your lifetime license is active and ready to use.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background-color:#161622;border:1px solid rgba(184,169,255,0.28);border-radius:12px;">
      <tr>
        <td style="padding:16px 18px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.14em;color:#b8a9ff;">License Key</div>
          <div style="margin-top:6px;font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;letter-spacing:0.06em;color:#ffffff;word-break:break-all;">${escapeHtml(input.licenseKey)}</div>
          <div style="margin-top:12px;font-size:12px;color:#a1a1b5;">
            <div><strong style="color:#e5e5ef;">Plan:</strong> ${escapeHtml(meta.label)} (${escapeHtml(meta.subtitle)})</div>
            <div style="margin-top:4px;"><strong style="color:#e5e5ef;">Order Ref:</strong> <span style="font-family:Consolas,Menlo,monospace;">${escapeHtml(input.purchaseId)}</span></div>
          </div>
        </td>
      </tr>
    </table>
    <div style="margin:18px 0 0;">
      <div style="font-size:13px;font-weight:600;color:#ffffff;margin-bottom:8px;">Activate on Windows</div>
      <ol style="margin:0;padding-left:18px;color:#c7c7d4;">
        <li style="margin-bottom:6px;">Open <strong style="color:#ffffff;">Atmos</strong> on Windows and open <strong style="color:#ffffff;">Settings → License</strong>.</li>
        <li style="margin-bottom:6px;">Paste your license key and click <strong style="color:#ffffff;">Activate</strong>.</li>
        <li>Keep this email for managing or transferring devices later.</li>
      </ol>
    </div>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "A5mos Studio · Atmos Peach",
      heading: "Purchase Confirmed & License Ready",
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}

export const TEST_PEACH_DUMMY_LICENSE_KEY = "ATMOS-TEST-NOT-A-REAL-LICENSE";

export function renderTestPeachLicenseEmail(input: {
  tier: PeachTierId;
  maxDevices: number;
  testId: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const base = renderPeachLicenseEmail({
    tier: input.tier,
    maxDevices: input.maxDevices,
    licenseKey: TEST_PEACH_DUMMY_LICENSE_KEY,
    purchaseId: input.testId,
    replyToEmail: input.replyToEmail,
  });
  const testNoticeText =
    "[TEST EMAIL — NOT A REAL PURCHASE OR LICENSE. No payment was processed and no Keygen license was issued.]";
  const testNoticeHtml =
    `<div style="margin:0 0 16px;padding:10px 14px;border-radius:8px;background-color:rgba(255,159,122,0.14);border:1px solid rgba(255,159,122,0.4);color:#ffd2bf;font-size:12px;font-weight:600;">` +
    `TEST EMAIL — NOT A REAL PURCHASE OR LICENSE. No Paddle charge or Keygen license was created.` +
    `</div>`;
  return {
    subject: `[TEST] ${base.subject}`,
    text: `${testNoticeText}\n\n${base.text}`,
    html: base.html.replace(
      '<p style="margin:0 0 16px;">',
      `${testNoticeHtml}<p style="margin:0 0 16px;">`,
    ),
  };
}

export function renderManageLinkEmail(input: {
  manageUrl: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const subject = "Manage Your Atmos Peach Devices";
  const text = [
    "Use the secure link below within 30 minutes to view or deactivate your Atmos Peach Windows devices:",
    "",
    input.manageUrl,
    "",
    `If you did not request this link, you can safely ignore this email or reply to ${input.replyToEmail}.`,
  ].join("\n");

  const safeUrl = escapeHtml(input.manageUrl);
  const bodyHtml = `
    <p style="margin:0 0 16px;">Use the button below within <strong style="color:#ffffff;">30 minutes</strong> to view or deactivate your Atmos Peach Windows devices.</p>
    <div style="margin:22px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#7c5cff;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Manage Devices</a>
    </div>
    <p style="margin:0;font-size:12px;color:#9a9aae;word-break:break-all;">Or open this link directly:<br /><a href="${safeUrl}" style="color:#b8a9ff;">${safeUrl}</a></p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "A5mos Studio · Device Portal",
      heading: "Manage Your Atmos Peach Devices",
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}

export function renderFulfillmentFailureEmail(input: {
  tier: PeachTierId;
  purchaseId: string;
  reason: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const meta = PEACH_TIERS[input.tier];
  const subject = `Action Required: ${meta.label} Order (${input.purchaseId})`;
  const text = [
    `We could not complete automatic license delivery for your ${meta.label} order.`,
    "",
    `Order Reference: ${input.purchaseId}`,
    `Status: ${input.reason}`,
    "",
    `Please reply to ${input.replyToEmail} with your Order Reference above and we will resolve or issue your key right away.`,
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 14px;">We encountered an issue completing your <strong style="color:#ffffff;">${escapeHtml(meta.label)}</strong> order.</p>
    <div style="margin:16px 0;padding:14px 16px;border-radius:12px;border:1px solid rgba(251,191,36,0.35);background-color:rgba(251,191,36,0.08);font-size:13px;color:#fde68a;">
      <div><strong>Order Reference:</strong> <span style="font-family:Consolas,Menlo,monospace;">${escapeHtml(input.purchaseId)}</span></div>
      <div style="margin-top:6px;"><strong>Details:</strong> ${escapeHtml(input.reason)}</div>
    </div>
    <p style="margin:0;">Please reply directly to <strong style="color:#ffffff;">${escapeHtml(input.replyToEmail)}</strong> with your Order Reference and our team will take care of it immediately.</p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "A5mos Studio · Order Notice",
      heading: "We Need to Finalize Your Order",
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}

export function renderVerificationOtpEmail(input: {
  otp: string;
  purpose: "activate" | "recover_key" | "rotate_recovery" | "manage_session";
  deviceName?: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const purposeTitle =
    input.purpose === "activate"
      ? "Device Activation Verification Code"
      : input.purpose === "recover_key"
        ? "License Recovery Verification Code"
        : input.purpose === "rotate_recovery"
          ? "Recovery Code Rotation Verification"
          : "License Management Verification Code";

  const actionLine =
    input.purpose === "activate"
      ? `Enter this 6-digit verification code in Atmos for Windows${input.deviceName ? ` (${input.deviceName})` : ""} to activate your Atmos Peach license:`
      : input.purpose === "recover_key"
        ? "Enter this 6-digit verification code to verify your identity and replace or inspect your compromised Atmos Peach license:"
        : input.purpose === "rotate_recovery"
          ? "Enter this 6-digit verification code to generate a new Atmos Peach Recovery Code (your previous Recovery Code will be invalidated):"
          : "Enter this 6-digit verification code to access Atmos Peach device management:";

  const subject = `${input.otp} — Your Atmos Peach Verification Code`;
  const text = [
    purposeTitle,
    "",
    actionLine,
    "",
    `Verification Code: ${input.otp}`,
    "",
    "This code expires in 10 minutes and can only be used once.",
    `If you did not request this code, do not share it with anyone and contact ${input.replyToEmail}.`,
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(actionLine)}</p>
    <div style="margin:18px 0;padding:18px;border-radius:14px;border:1px solid rgba(128,101,255,0.45);background-color:#131020;text-align:center;">
      <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#b8a9ff;margin-bottom:8px;">6-Digit Verification Code</div>
      <div style="font-family:Consolas,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:0.28em;color:#ffffff;">${escapeHtml(input.otp)}</div>
    </div>
    <p style="margin:0 0 8px;font-size:12px;color:#b8b8cc;">This code expires in <strong style="color:#ffffff;">10 minutes</strong> and is single-use.</p>
    <p style="margin:0;font-size:12px;color:#9a9aae;">If you did not initiate this request, ignore this email or contact ${escapeHtml(input.replyToEmail)}.</p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "A5mos Studio · Security Verification",
      heading: purposeTitle,
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}

export function renderKeyReplacementEmail(input: {
  tier: PeachTierId;
  maxDevices: number;
  replacementKey: string;
  purchaseId: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const meta = PEACH_TIERS[input.tier];
  const subject = `Your Replacement ${meta.label} License Key`;
  const text = [
    `Your previous ${meta.label} license key has been revoked and replaced.`,
    "",
    `Replacement License Key: ${input.replacementKey}`,
    `Plan: ${meta.label} (${meta.subtitle})`,
    `Order Reference: ${input.purchaseId}`,
    "",
    "Important:",
    "- Your old license key can no longer register new devices and will be rejected on online revalidation.",
    "- Existing offline installations will continue working during normal offline grace until their next online check, after which you should activate using your replacement key above.",
    "",
    `If you did not request this replacement, contact ${input.replyToEmail} immediately.`,
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;">Your previous <strong style="color:#ffffff;">${escapeHtml(meta.label)}</strong> license key has been revoked and replaced with a new key under your original purchase.</p>
    <div style="margin:18px 0;padding:18px;border-radius:14px;border:1px solid rgba(128,101,255,0.4);background-color:#131020;">
      <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#b8a9ff;margin-bottom:8px;">Replacement License Key</div>
      <div style="font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;letter-spacing:0.06em;color:#ffffff;word-break:break-all;">${escapeHtml(input.replacementKey)}</div>
      <div style="margin-top:10px;font-size:12px;color:#b8b8cc;">Plan: ${escapeHtml(meta.label)} (${escapeHtml(meta.subtitle)})</div>
      <div style="margin-top:4px;font-size:12px;color:#9a9aae;">Order Ref: ${escapeHtml(input.purchaseId)}</div>
    </div>
    <p style="margin:0 0 8px;font-size:12px;color:#d8d8e8;">Any PC you still use should be activated with this replacement key once its next online validation runs.</p>
    <p style="margin:0;font-size:12px;color:#9a9aae;">If you did not authorize this replacement, reply to ${escapeHtml(input.replyToEmail)} immediately.</p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "A5mos Studio · Security Replacement",
      heading: "License Key Replaced",
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}

export function renderSecurityAlertEmail(input: {
  title: string;
  summary: string;
  purchaseId: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const subject = `Atmos Peach Security Notice: ${input.title}`;
  const text = [
    input.title,
    "",
    input.summary,
    "",
    `Order Reference: ${input.purchaseId}`,
    `If this wasn't you, contact ${input.replyToEmail} immediately.`,
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 14px;">${escapeHtml(input.summary)}</p>
    <div style="margin:14px 0;padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);background-color:#12101c;font-size:12px;color:#b8b8cc;">
      Order Reference: <span style="font-family:Consolas,Menlo,monospace;color:#ffffff;">${escapeHtml(input.purchaseId)}</span>
    </div>
    <p style="margin:0;font-size:12px;color:#9a9aae;">If you did not perform this action, contact ${escapeHtml(input.replyToEmail)} immediately.</p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "A5mos Studio · Security Notice",
      heading: input.title,
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}
