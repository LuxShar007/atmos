/**
 * Safe server-side SendGrid verification CLI script.
 * Never exposed as a public HTTP endpoint.
 *
 * Usage:
 *   node scripts/test-sendgrid.mjs --to you@example.com --dry-run
 *   node scripts/test-sendgrid.mjs --to you@example.com --confirm
 */
import sgMail from "@sendgrid/mail";

const args = process.argv.slice(2);
const toIdx = args.indexOf("--to");
const toEmail = toIdx >= 0 ? (args[toIdx + 1] ?? "").trim() : "";
const dryRun = args.includes("--dry-run");
const confirmed = args.includes("--confirm");

const apiKey = (process.env.SENDGRID_API_KEY ?? "").trim();
const fromEmail = (process.env.EMAIL_FROM ?? "studioa5mos@gmail.com").trim();
const fromName = (process.env.EMAIL_FROM_NAME ?? "A5mos Studio").trim();
const replyTo = (process.env.EMAIL_REPLY_TO ?? fromEmail).trim();

if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
  console.error("Usage: node scripts/test-sendgrid.mjs --to <test-recipient> [--dry-run | --confirm]");
  process.exit(1);
}

if (!apiKey) {
  console.error("Missing SENDGRID_API_KEY in environment.");
  process.exit(1);
}

if (!fromEmail) {
  console.error("Missing EMAIL_FROM in environment.");
  process.exit(1);
}

const payload = {
  to: toEmail,
  from: { email: fromEmail, name: fromName },
  replyTo,
  subject: "[Atmos Test] SendGrid Configuration Verification",
  text: "This is a controlled server-side test email from A5mos Studio confirming Twilio SendGrid configuration.",
  html: `<div style="font-family:Inter,Arial,sans-serif;padding:20px;background:#101018;color:#f5f5f7;border-radius:12px;">
    <strong style="color:#b8a9ff;">A5mos Studio · Atmos</strong>
    <p>Controlled server-side Twilio SendGrid verification email.</p>
  </div>`,
};

if (dryRun || !confirmed) {
  console.log("[dry-run] SendGrid payload validated (no email sent). Pass --confirm to send.");
  console.log(JSON.stringify({ from: payload.from, replyTo: payload.replyTo, to: payload.to, subject: payload.subject }));
  process.exit(0);
}

sgMail.setApiKey(apiKey);
const [res] = await sgMail.send(payload);
const msgId = res?.headers?.["x-message-id"] ?? "none";
console.log(`[sendgrid] accepted status=${res.statusCode} messageId=${msgId}`);
