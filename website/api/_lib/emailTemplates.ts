import { PEACH_TIERS, type PeachTierId } from "./peachBackend.js";

const EMAIL_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeAbsoluteUrl(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString().replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

function formatPaddleTotal(amountMinor?: string | null, currency?: string | null): string | null {
  const code = currency?.trim().toUpperCase();
  if (!code || amountMinor == null || amountMinor.trim() === "") return null;
  const amount = Number(amountMinor);
  if (!Number.isFinite(amount)) return null;
  try {
    const fractionDigits = new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
    }).resolvedOptions().maximumFractionDigits ?? 2;
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(amount / Math.pow(10, fractionDigits));
  } catch {
    return `${code} ${amountMinor}`;
  }
}

function wrapAtmosEmailShell(input: {
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  replyToEmail: string;
  siteUrl?: string | null;
}): string {
  const eyebrow = escapeHtml(input.eyebrow);
  const heading = escapeHtml(input.heading);
  const replyTo = escapeHtml(input.replyToEmail);
  const siteUrl = safeAbsoluteUrl(input.siteUrl);
  const footerLink = siteUrl
    ? `<a href="${escapeHtml(siteUrl)}" style="color:#d9b6f0;text-decoration:none;">${escapeHtml(new URL(siteUrl).hostname)}</a>`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#07070b;color:#f5f3f8;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','SF Pro Text','Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#07070b;padding:36px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:660px;background-color:#101018;border:1px solid rgba(255,255,255,0.12);border-radius:7px;overflow:hidden;">
            <tr>
              <td style="padding:22px 30px 18px;background-color:#141417;border-bottom:1px solid rgba(255,255,255,0.1);">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" style="font-size:10px;font-weight:750;letter-spacing:0;text-transform:uppercase;color:#f1e9ed;">A5MOS STUDIO <span style="color:#eaaac2;">/</span> ATMOS PEACH</td>
                    <td align="right" style="font-size:9px;font-weight:700;letter-spacing:0;color:#96969e;">WINDOWS EDITION</td>
                  </tr>
                </table>
                <div style="margin-top:31px;font-size:10px;font-weight:700;letter-spacing:0;text-transform:uppercase;color:#e6b7d1;">${eyebrow}</div>
                <h1 style="margin:9px 0 4px;font-size:30px;line-height:1.12;font-weight:650;letter-spacing:-0.04em;color:#ffffff;">${heading}</h1>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#a8a8b0;">A considered desktop experience. Yours for a lifetime.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 30px 30px;font-size:14px;line-height:1.7;color:#d1d1d6;">
                ${input.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 30px 20px;border-top:1px solid rgba(255,255,255,0.09);background-color:#0b0b11;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="font-size:11px;line-height:1.7;color:#8f8798;">
                      <div style="font-weight:650;color:#c9bfd2;">A5mos Studio · Atmos for Windows</div>
                      <div style="margin-top:3px;">${footerLink}</div>
                      <div style="margin-top:5px;">Need a hand? Reply to <a href="mailto:${replyTo}" style="color:#e3b9d0;text-decoration:none;">${replyTo}</a>.</div>
                    </td>
                    <td align="right" valign="middle" style="font-size:9px;line-height:1.5;letter-spacing:0;color:#766c80;">DESIGNED TO<br />FEEL DIFFERENT.</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
          <div style="max-width:620px;margin:14px auto 0;font-size:10px;line-height:1.6;color:#6f6879;text-align:center;">This email confirms the Atmos Peach purchase recorded for the order reference shown above.</div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}


function desktopProductGraphicHtml(): string {
  return [
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;background-color:#101013;border-top:1px solid #34343a;border-bottom:1px solid #34343a;">',
    '<tr><td valign="middle" style="padding:16px 16px 16px 0;">',
    '<div style="font-size:8px;font-weight:700;letter-spacing:0;color:#e6a9b9;">ATMOS / PEACH</div>',
    '<div style="margin-top:7px;font-size:17px;line-height:1.18;font-weight:650;letter-spacing:-0.035em;color:#f5f5f7;">Made for your desktop.</div>',
    '<div style="margin-top:6px;font-size:10px;line-height:1.55;color:#a3a3ab;">A quieter, more considered way to personalise Windows.</div>',
    '</td><td width="156" valign="middle" align="right" style="padding:12px 12px 12px 0;">',
    '<table role="presentation" width="130" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #74747c;background-color:#0c0c0f;">',
    '<tr><td height="9" style="border-bottom:1px solid #3c3c43;padding-left:7px;font-size:6px;color:#e6a9b9;">&#9679; <span style="color:#777780;">&#9679; &#9679;</span></td></tr>',
    '<tr><td valign="bottom" height="43" style="padding:0 8px 7px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="1" border="0"><tr>',
    '<td valign="bottom"><div style="height:7px;background:#7e6470;"></div></td>',
    '<td valign="bottom"><div style="height:15px;background:#ba8797;"></div></td>',
    '<td valign="bottom"><div style="height:10px;background:#9a7380;"></div></td>',
    '<td valign="bottom"><div style="height:22px;background:#e6a9b9;"></div></td>',
    '<td valign="bottom"><div style="height:13px;background:#ae7f8c;"></div></td>',
    '<td valign="bottom"><div style="height:18px;background:#d494a6;"></div></td>',
    '<td valign="bottom"><div style="height:8px;background:#805f6a;"></div></td>',
    '</tr></table></td></tr></table>',
    '<div style="height:4px;width:140px;background:#74747c;margin:0 0 0 auto;"></div>',
    '</td></tr></table>'
  ].join("");
}

export function renderPeachLicenseEmail(input: {
  tier: PeachTierId;
  maxDevices: number;
  licenseKey: string;
  purchaseId: string;
  invoiceNumber?: string | null;
  replyToEmail: string;
  customerEmail?: string;
  transactionId?: string | null;
  amountMinor?: string | null;
  currency?: string | null;
  issuedAt?: string | null;
  siteUrl?: string | null;
}): { subject: string; text: string; html: string } {
  const meta = PEACH_TIERS[input.tier];
  const subject = `Atmos Peach is ready - your receipt and activation guide`;
  const total = formatPaddleTotal(input.amountMinor, input.currency);
  const siteUrl = safeAbsoluteUrl(input.siteUrl);
  const downloadUrl = siteUrl ? `${siteUrl}/download` : null;
  const manageUrl = siteUrl ? `${siteUrl}/manage` : null;
  const deviceLabel = input.maxDevices === 1 ? "1 Windows PC" : `up to ${input.maxDevices} Windows PCs`;
  const finalStep =
    input.maxDevices === 1
      ? "Activate one Windows PC. To move the license later, deactivate the current PC before activating a replacement."
      : `Repeat the same activation steps on each additional PC, using the same license key, up to ${input.maxDevices} active Windows PCs.`;
  const text = [
    `Your Atmos Peach purchase is confirmed - ${meta.label}.`,
    "",
    `Plan: ${meta.label} (${deviceLabel})`,
    ...(input.invoiceNumber ? [`Invoice number: ${input.invoiceNumber}`] : []),
    `Order reference: ${input.purchaseId}`,
    `Payment reference: ${input.transactionId ?? "See payment provider receipt"}`,
    `Amount paid: ${total ?? "See payment provider receipt"}`,
    `License key: ${input.licenseKey}`,
    "",
    "Your invoice and activation guide are attached as a PDF.",
    "",
    "Activate on Windows:",
    "1. Install Atmos for Windows.",
    "2. Open Atmos > Settings > License.",
    "3. Paste the license key and select Activate.",
    `4. ${finalStep}`,
    "",
    manageUrl ? `Manage devices: ${manageUrl}` : "",
    downloadUrl ? `Download Atmos: ${downloadUrl}` : "",
    "",
    "Keep the license key private. The current desktop activation checks the device allowance assigned to your purchase.",
    `Support: ${input.replyToEmail}`,
  ].filter(Boolean).join("\n");

  const tier = escapeHtml(meta.label);
  const key = escapeHtml(input.licenseKey);
  const order = escapeHtml(input.purchaseId);
  const customer = escapeHtml(input.customerEmail ?? "");
  const paid = escapeHtml(total ?? "Shown on your payment provider receipt");
  const paymentRef = escapeHtml(input.transactionId ?? "Recorded by payment provider");
  const downloadCta = downloadUrl
    ? `<a href="${escapeHtml(downloadUrl)}" style="display:inline-block;padding:13px 19px;border-radius:7px;background-color:#E6A9B9;color:#171216;font-size:12px;font-weight:750;letter-spacing:0;text-decoration:none;">DOWNLOAD ATMOS</a>`
    : "";
  const manageCta = manageUrl
    ? `<a href="${escapeHtml(manageUrl)}" style="display:inline-block;padding:12px 18px;border-radius:7px;border:1px solid rgba(232,181,205,0.42);background-color:rgba(232,181,205,0.08);color:#e6a9b9;font-size:12px;font-weight:700;text-decoration:none;">MANAGE DEVICES</a>`
    : "";
  const bodyHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">
      <tr>
        <td valign="middle">
          <div style="font-size:10px;font-weight:700;letter-spacing:0;color:#92929b;">PURCHASE CONFIRMED</div>
          <div style="margin-top:5px;font-size:19px;line-height:1.3;font-weight:680;color:#ffffff;">Your Peach license is ready.</div>
          <div style="margin-top:5px;font-size:12px;color:#aaa1b4;">Lifetime access for ${escapeHtml(deviceLabel)}.</div>
        </td>
        <td align="right" valign="middle" style="padding-left:12px;">
          <span style="display:inline-block;padding:7px 11px;border-radius:4px;border:1px solid #395b48;background-color:#142019;font-size:9px;font-weight:750;letter-spacing:0;color:#b6dfc8;">PAID</span>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;border:1px solid rgba(255,255,255,0.13);border-radius:8px;background-color:#171321;">
      <tr>
        <td style="padding:18px 20px 13px;">
          <div style="font-size:9px;font-weight:700;letter-spacing:0;color:#e6a9b9;">YOUR LICENSE KEY</div>
          <div style="margin-top:10px;padding:15px 13px;border-radius:6px;background-color:#0d0d10;border:1px solid #3a3a42;font-family:${EMAIL_FONT_STACK};font-size:15px;font-weight:750;line-height:1.55;letter-spacing:0.01em;color:#ffffff;overflow-wrap:anywhere;word-break:break-word;">${key}</div>
          <div style="margin-top:9px;font-size:10px;color:#8e8e97;">Select the code to copy it. Keep it private and store the attached PDF somewhere safe.</div>
        </td>
      </tr>
      <tr>
        <td style="padding:0 20px 17px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);">
                <div style="font-size:9px;letter-spacing:0;color:#909098;">PLAN</div>
                <div style="margin-top:3px;font-size:12px;font-weight:650;color:#f4edf7;">${tier}</div>
              </td>
              <td style="padding:10px 0 0 14px;border-top:1px solid rgba(255,255,255,0.08);">
                <div style="font-size:9px;letter-spacing:0;color:#909098;">AMOUNT PAID</div>
                <div style="margin-top:3px;font-size:12px;font-weight:650;color:#f4edf7;">${paid}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 23px;">
      <tr>
        <td style="padding:0 0 8px;font-size:9px;letter-spacing:0;font-weight:700;color:#a99bbf;">ORDER DETAILS</td>
      </tr>
      <tr>
        <td style="padding:12px 14px;border-radius:8px;background-color:#141417;border:1px solid #34343a;">
          <div style="font-size:10px;color:#90879b;">ORDER REFERENCE</div>
          <div style="margin-top:3px;font-size:11px;font-family:${EMAIL_FONT_STACK};color:#d9d9df;overflow-wrap:anywhere;">${order}</div>
          ${input.invoiceNumber ? `<div style="margin-top:10px;font-size:10px;color:#90879b;">INVOICE NUMBER</div><div style="margin-top:3px;font-size:11px;font-family:${EMAIL_FONT_STACK};color:#d9d9df;">${escapeHtml(input.invoiceNumber)}</div>` : ""}
          <div style="margin-top:10px;font-size:10px;color:#90879b;">PAYMENT REFERENCE</div>
          <div style="margin-top:3px;font-size:11px;font-family:${EMAIL_FONT_STACK};color:#d9d9df;overflow-wrap:anywhere;">${paymentRef}</div>
          ${customer ? `<div style="margin-top:10px;font-size:10px;color:#90879b;">PURCHASE EMAIL</div><div style="margin-top:3px;font-size:11px;color:#d9d9df;">${customer}</div>` : ""}
        </td>
      </tr>
    </table>

    <div style="margin:0 0 8px;font-size:14px;font-weight:700;color:#ffffff;">Activate your ${input.maxDevices} ${input.maxDevices === 1 ? "device" : "devices"}</div>
    <div style="margin-bottom:15px;font-size:11px;line-height:1.7;color:#b0b0b8;">
      <strong style="color:#ffffff;">01</strong> Install Atmos for Windows.<br />
      <strong style="color:#ffffff;">02</strong> Open <strong style="color:#ffffff;">Settings -&gt; License</strong>.<br />
      <strong style="color:#ffffff;">03</strong> Paste the key above and select <strong style="color:#ffffff;">Activate</strong>.<br />
      <strong style="color:#ffffff;">04</strong> ${escapeHtml(finalStep)}
    </div>
    <div style="margin:17px 0;padding:14px 16px;border-radius:6px;border:1px solid #3a3035;background-color:#151518;font-size:11px;line-height:1.6;color:#c6c6cc;">
      <strong style="color:#e6a9b9;">Your PDF is attached.</strong> It includes the purchase receipt, your license key, and this device-specific activation guide.
    </div>
    ${downloadCta ? `<div style="margin-top:20px;">${downloadCta} ${manageCta ? `&nbsp;&nbsp;${manageCta}` : ""}</div>` : manageCta ? `<div style="margin-top:20px;">${manageCta}</div>` : ""}
    <p style="margin:18px 0 0;font-size:10px;line-height:1.6;color:#85858e;">For device transfers, use Manage Devices and request a secure link to the purchase email. The current desktop activation uses your license key and enforces the device count on your plan.</p>
  `;

  const polishedBodyHtml = bodyHtml.replace(
    '    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">',
    desktopProductGraphicHtml() + '\n    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">',
  );

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "YOUR PURCHASE IS COMPLETE",
      heading: "Your Atmos Peach is ready.",
      bodyHtml: polishedBodyHtml,
      replyToEmail: input.replyToEmail,
      siteUrl,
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
    "[TEST EMAIL - NOT A REAL PURCHASE OR LICENSE. No payment was processed and no Keygen license was issued.]";
  const testNoticeHtml =
    `<div style="margin:0 0 16px;padding:11px 14px;border-radius:6px;background-color:rgba(255,159,122,0.10);border:1px solid rgba(255,159,122,0.34);color:#ffd2bf;font-size:11px;font-weight:700;letter-spacing:0;">` +
    "TEST EMAIL - NOT A REAL PURCHASE OR LICENSE. No Paddle charge or Keygen license was created." +
    "</div>";
  return {
    subject: `[TEST] ${base.subject}`,
    text: `${testNoticeText}\n\n${base.text}`,
    html: base.html.replace(
      '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">',
      `${testNoticeHtml}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">`,
    ),
  };
}

export function renderManageLinkEmail(input: {
  manageUrl: string;
  replyToEmail: string;
}): { subject: string; text: string; html: string } {
  const subject = "Manage your Atmos Peach devices";
  const text = [
    "Use this secure link within 30 minutes to view or deactivate your Atmos Peach Windows devices:",
    "",
    input.manageUrl,
    "",
    `If you did not request this link, ignore this email or reply to ${input.replyToEmail}.`,
  ].join("\n");

  const safeUrl = escapeHtml(input.manageUrl);
  const bodyHtml = `
    <p style="margin:0 0 14px;">Use this private link within <strong style="color:#ffffff;">30 minutes</strong> to review the Windows devices using your Atmos Peach license.</p>
    <div style="margin:20px 0 18px;">
      <a href="${safeUrl}" style="display:inline-block;padding:13px 20px;border-radius:7px;background-color:#e6a9b9;color:#ffffff;font-size:12px;font-weight:750;letter-spacing:0;text-decoration:none;">OPEN DEVICE MANAGER</a>
    </div>
    <p style="margin:0;font-size:11px;line-height:1.6;color:#9a91a4;word-break:break-all;">Or open this link directly:<br /><a href="${safeUrl}" style="color:#e1b9d2;">${safeUrl}</a></p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "PRIVATE DEVICE ACCESS",
      heading: "Manage your devices.",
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
  const subject = `Action needed: your ${meta.label} order`;
  const text = [
    `We could not complete automatic license delivery for your ${meta.label} order.`,
    "",
    `Order reference: ${input.purchaseId}`,
    `Status: ${input.reason}`,
    "",
    `Reply to ${input.replyToEmail} with the order reference and our team will help.`,
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 14px;">We encountered an issue completing your <strong style="color:#ffffff;">${escapeHtml(meta.label)}</strong> purchase.</p>
    <div style="margin:16px 0;padding:15px 17px;border-radius:8px;border:1px solid rgba(245,190,129,0.32);background-color:rgba(245,190,129,0.07);font-size:12px;color:#f4d6ae;">
      <div><strong>Order reference:</strong> <span style="font-family:${EMAIL_FONT_STACK};">${escapeHtml(input.purchaseId)}</span></div>
      <div style="margin-top:6px;"><strong>Details:</strong> ${escapeHtml(input.reason)}</div>
    </div>
    <p style="margin:0;">Reply to <a href="mailto:${escapeHtml(input.replyToEmail)}" style="color:#e1b9d2;">${escapeHtml(input.replyToEmail)}</a> with your order reference and we'll help resolve this.</p>
  `;

  return {
    subject,
    text,
    html: wrapAtmosEmailShell({
      eyebrow: "ORDER UPDATE",
      heading: "We need to complete your order.",
      bodyHtml,
      replyToEmail: input.replyToEmail,
    }),
  };
}
