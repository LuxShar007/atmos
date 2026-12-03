#!/usr/bin/env node
/**
 * Local-only Sandbox verification helper to inspect or retrieve a Keygen license
 * by Paddle transaction ID or internal purchase ID.
 *
 * Usage:
 *   node website/scripts/sandbox-license-lookup.mjs --transaction-id txn_... [--reveal-key]
 *   node website/scripts/sandbox-license-lookup.mjs --purchase-id peach_... [--reveal-key]
 *
 * Credentials:
 *   Reads KEYGEN_ACCOUNT_ID and KEYGEN_ADMIN_TOKEN from process.env (or --env-file <path>).
 *   Never logs or prints tokens. Only prints the raw license key when --reveal-key is passed.
 */
import fs from "node:fs";
import readline from "node:readline";

function parseArgs(argv) {
  const args = {
    transactionId: "",
    purchaseId: "",
    envFile: "",
    revealKey: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--transaction-id" && argv[i + 1]) args.transactionId = argv[++i];
    else if (a === "--purchase-id" && argv[i + 1]) args.purchaseId = argv[++i];
    else if (a === "--env-file" && argv[i + 1]) args.envFile = argv[++i];
    else if (a === "--reveal-key") args.revealKey = true;
  }
  return args;
}

function loadEnvFile(filePath, env) {
  if (!filePath || !fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!env[m[1]]) env[m[1]] = val;
  }
}

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const onData = (char) => {
      const s = char.toString();
      if (s === "\n" || s === "\r" || s === "\u0004") {
        process.stdin.off("data", onData);
      } else {
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);
        process.stdout.write(question);
      }
    };
    process.stdin.on("data", onData);
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function maskKey(key) {
  if (!key || key.length < 10) return "****";
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

const args = parseArgs(process.argv.slice(2));
if (!args.transactionId && !args.purchaseId) {
  console.error(
    "Usage: node website/scripts/sandbox-license-lookup.mjs --transaction-id <txn_...> | --purchase-id <peach_...> [--env-file <path>] [--reveal-key]",
  );
  process.exit(1);
}

const env = { ...process.env };
if (args.envFile) loadEnvFile(args.envFile, env);

const accountId = env.KEYGEN_ACCOUNT_ID?.trim() || (await promptHidden("KEYGEN_ACCOUNT_ID: "));
const adminToken = env.KEYGEN_ADMIN_TOKEN?.trim() || (await promptHidden("KEYGEN_ADMIN_TOKEN (hidden): "));

if (!accountId || !adminToken) {
  console.error("KEYGEN_ACCOUNT_ID and KEYGEN_ADMIN_TOKEN are required.");
  process.exit(1);
}

const filterKey = args.transactionId ? "paddleTransactionId" : "purchaseId";
const filterVal = args.transactionId || args.purchaseId;
const url = `https://api.keygen.sh/v1/accounts/${encodeURIComponent(accountId)}/licenses?metadata[${filterKey}]=${encodeURIComponent(filterVal)}`;

const res = await fetch(url, {
  headers: {
    Authorization: `Bearer ${adminToken}`,
    Accept: "application/vnd.api+json",
  },
});

if (!res.ok) {
  console.error(`Keygen lookup failed (${res.status}).`);
  process.exit(1);
}

const json = await res.json();
const match = (json.data ?? []).find(
  (item) => item.attributes?.metadata?.[filterKey] === filterVal,
);

if (!match) {
  console.error(`No Keygen license found for ${filterKey}=${filterVal}.`);
  process.exit(1);
}

const attrs = match.attributes ?? {};
const meta = attrs.metadata ?? {};
const out = {
  licenseId: match.id,
  status: attrs.status ?? null,
  tier: meta.tier ?? null,
  maxDevices: attrs.maxMachines ?? meta.maxDevices ?? null,
  purchaseId: meta.purchaseId ?? null,
  paddleTransactionId: meta.paddleTransactionId ?? null,
  email: meta.email ?? null,
  ...(args.revealKey ? { licenseKey: attrs.key } : { licenseKeyMasked: maskKey(attrs.key) }),
};

console.log(JSON.stringify(out, null, 2));
