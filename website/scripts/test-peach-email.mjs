/**
 * Safe interactive CLI script for testing Atmos Peach transactional email delivery via SendGrid.
 *
 * Security & safety guarantees:
 * - Never exposed as an HTTP endpoint.
 * - Prompts interactively for a single recipient email address (no bulk sending).
 * - Uses dummy license key `ATMOS-TEST-NOT-A-REAL-LICENSE` and `test_peach_<id>`.
 * - Does not create a Paddle transaction, issue a Keygen license, or touch `peach_orders`.
 * - Attaches `customArgs: { purchaseId: testId, testId, testMode: "true", tier: "PEACH_1_DEVICE" }`
 *   so `/api/sendgrid/webhook` records delivery events in `webhook_events` without touching real purchases.
 *
 * Usage (from website/):
 *   node scripts/test-peach-email.mjs
 *   node scripts/test-peach-email.mjs --dry-run
 */
import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import sgMail from "@sendgrid/mail";

const dryRun = process.argv.includes("--dry-run");
const apiKey = (process.env.SENDGRID_API_KEY ?? "").trim();
const fromEmail = (process.env.EMAIL_FROM ?? process.env.SENDGRID_FROM_EMAIL ?? "").trim();
const fromName = (process.env.EMAIL_FROM_NAME ?? process.env.SENDGRID_FROM_NAME ?? "A5mos Studio").trim();
const replyTo = (process.env.EMAIL_REPLY_TO ?? fromEmail).trim();

if (!dryRun && !apiKey) {
  console.error("Missing SENDGRID_API_KEY in environment.");
  process.exit(1);
}
if (!fromEmail) {
  console.error("Missing EMAIL_FROM (or SENDGRID_FROM_EMAIL) in environment.");
  process.exit(1);
}

const rl = readline.createInterface({ input, output });
let recipient = "";
let confirmed = false;

try {
  const rawRecipient = await rl.question("Enter recipient email address for the Atmos Peach test email: ");
  if (/[\r\n,;]/.test(rawRecipient)) {
    console.error("Rejected: provide a single email address without commas, semicolons, or newlines.");
    process.exit(1);
  }
  recipient = rawRecipient.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    console.error("Rejected: invalid email address format.");
    process.exit(1);
  }

  if (!dryRun) {
    const answer = await rl.question('Type "send" to dispatch the test email: ');
    confirmed = answer.trim().toLowerCase() === "send";
    if (!confirmed) {
      console.log("Aborted. No email was sent.");
      process.exit(0);
    }
  }
} finally {
  rl.close();
}

const testId = `test_peach_${crypto.randomBytes(6).toString("hex")}`;
const dummyKey = "ATMOS-TEST-NOT-A-REAL-LICENSE";
const tierLabel = "Atmos Peach — 1 Device";
const subject = `[TEST] Your ${tierLabel} License Key`;

const text = [
  "[TEST EMAIL — NOT A REAL PURCHASE OR LICENSE. No payment was processed and no Keygen license was issued.]",
  "",
  `Thank you for purchasing ${tierLabel} (Lifetime license · 1 Windows PC).`,
  "",
  "Tier: Atmos Peach (1 Device) (1 active Windows PC)",
  `Purchase Reference: ${testId}`,
  `License Key: ${dummyKey}`,
  "",
  "How to activate Atmos Peach on Windows:",
  "1. Open Atmos and go to Settings -> License.",
  "2. Paste your license key above and click Activate.",
  "3. Keep this email for future device transfers.",
  "",
  `Support: ${replyTo}`,
].join("\n");

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#07070b;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07070b;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#101018;border:1px solid rgba(255,255,255,0.1);border-radius:18px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 20px;border-bottom:1px solid rgba(255,255,255,0.08);background:linear-gradient(135deg,rgba(168,85,247,0.18),rgba(255,159,122,0.08));">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#b8a9ff;">A5mos Studio · Atmos Peach</div>
                <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;font-weight:600;color:#ffffff;">Purchase Confirmed &amp; License Ready</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px;font-size:14px;line-height:1.65;color:#d4d4dc;">
                <div style="margin:0 0 16px;padding:10px 14px;border-radius:8px;background-color:rgba(255,159,122,0.14);border:1px solid rgba(255,159,122,0.4);color:#ffd2bf;font-size:12px;font-weight:600;">TEST EMAIL — NOT A REAL PURCHASE OR LICENSE. No Paddle charge or Keygen license was created.</div>
                <p style="margin:0 0 16px;">Thank you for upgrading to <strong style="color:#ffffff;">${tierLabel}</strong>. Your lifetime license is active and ready to use.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background-color:#161622;border:1px solid rgba(184,169,255,0.28);border-radius:12px;">
                  <tr>
                    <td style="padding:16px 18px;">
                      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.14em;color:#b8a9ff;">License Key</div>
                      <div style="margin-top:6px;font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;letter-spacing:0.06em;color:#ffffff;word-break:break-all;">${dummyKey}</div>
                      <div style="margin-top:12px;font-size:12px;color:#a1a1b5;">
                        <div><strong style="color:#e5e5ef;">Plan:</strong> ${tierLabel} (1 Windows PC)</div>
                        <div style="margin-top:4px;"><strong style="color:#e5e5ef;">Order Ref:</strong> <span style="font-family:Consolas,Menlo,monospace;">${testId}</span></div>
                      </div>
                    </td>
                  </tr>
                </table>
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

if (dryRun) {
  console.log(
    JSON.stringify({
      dryRun: true,
      testId,
      subject,
      fromEmail,
      fromName,
      customArgs: { purchaseId: testId, testId, testMode: "true", tier: "PEACH_1_DEVICE" },
    }),
  );
  process.exit(0);
}

sgMail.setApiKey(apiKey);
const [response] = await sgMail.send({
  to: recipient,
  from: { email: fromEmail, name: fromName },
  replyTo,
  subject,
  text,
  html,
  customArgs: {
    purchaseId: testId,
    testId,
    testMode: "true",
    tier: "PEACH_1_DEVICE",
  },
});

const statusCode = response?.statusCode ?? 0;
const messageId = response?.headers?.["x-message-id"] ?? "none";
console.log(JSON.stringify({ sent: true, statusCode, messageId, testId }));
console.log(
  `Verify delivery in Production Event Webhook logs or Turso webhook_events for testId=${testId} (event_type: sendgrid.test.delivered / bounce / dropped / deferred).`,
);
