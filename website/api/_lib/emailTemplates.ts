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
  <body style="margin:0;padding:0;background-color:#07070b;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07070b;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#101018;border:1px solid rgba(255,255,255,0.1);border-radius:18px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 20px;border-bottom:1px solid rgba(255,255,255,0.08);background:linear-gradient(135deg,rgba(168,85,247,0.18),rgba(255,159,122,0.08));">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#b8a9ff;">${eyebrow}</div>
                <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;font-weight:600;color:#ffffff;">${heading}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px;font-size:14px;line-height:1.65;color:#d4d4dc;">
                ${input.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;border-top:1px solid rgba(255,255,255,0.08);background-color:#0c0c12;font-size:12px;line-height:1.5;color:#8e8ea0;">
                <div>A5mos Studio · Atmos for Windows</div>
                <div style="margin-top:4px;">Need help? Reply to <a href="mailto:${replyTo}" style="color:#b8a9ff;text-decoration:none;">${replyTo}</a>.</div>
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

export function renderAccountLinkEmail(input: {
  linkUrl: string;
  orderId: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const subject = "Confirm Linking Your Atmos Peach Order";
  const text = [
    `We received a request to link Atmos Peach order ${input.orderId} to your Atmos Account.`,
    "",
    "If you initiated this request, open the secure link below within 15 minutes while signed in:",
    input.linkUrl,
    "",
    `If you did not request this, ignore this email or contact ${input.replyToEmail}.`,
  ].join("\n");

  const safeUrl = escapeHtml(input.linkUrl);
  const bodyHtml = `
    <p style="margin:0 0 16px;">Confirm linking Atmos Peach order <span style="font-family:Consolas,Menlo,monospace;color:#ffffff;">${escapeHtml(input.orderId)}</span> to your Atmos Account. This link expires in <strong style="color:#ffffff;">15 minutes</strong>.</p>
    <div style="margin:22px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#7c5cff;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Confirm Order Link</a>
    </div>
    <p style="margin:0;font-size:12px;color:#9a9aae;word-break:break-all;">Or open this link directly:<br /><a href="${safeUrl}" style="color:#b8a9ff;">${safeUrl}</a></p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "Atmos Account · Security",
      heading: "Confirm Order Link",
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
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
