#!/usr/bin/env node
/**
 * Local-only read-only diagnostic to inspect Paddle Sandbox prices and products
 * without printing or logging the API key.
 *
 * Usage:
 *   node website/scripts/sandbox-check-prices.mjs
 */
import readline from "node:readline";

const CONFIGURED_PRICES = [
  { tier: "PEACH_1_DEVICE", id: "pri_01m8v0kpvm78whf0w0e9fskxz5" },
  { tier: "PEACH_3_DEVICES", id: "pri_01m8v0mt43qyweg1hpvbb4e1jq" },
  { tier: "PEACH_5_DEVICES", id: "pri_01m8v0nsw5z7nanzqdza0kyd4j" },
];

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

const apiKey =
  process.env.PADDLE_API_KEY?.trim() ||
  (await promptHidden("PADDLE_API_KEY (Sandbox, hidden): "));

if (!apiKey) {
  console.error("PADDLE_API_KEY is required.");
  process.exit(1);
}

const keyPrefix = apiKey.slice(0, 9);
console.log("Key prefix:", keyPrefix + "...", "len=" + apiKey.length);
if (keyPrefix.startsWith("test_")) {
  console.log("WARNING: This looks like a client-side token (test_), not a server API key (pdl_sdbx_apikey_...)!");
} else if (keyPrefix.startsWith("pdl_live_")) {
  console.log("WARNING: This looks like a LIVE API key, not a SANDBOX key (pdl_sdbx_apikey_...)!");
}

const baseUrl = "https://sandbox-api.paddle.com";
const headers = {
  Authorization: `Bearer ${apiKey}`,
  "Content-Type": "application/json",
};

console.log("\n--- Checking configured price IDs on sandbox-api.paddle.com ---");
for (const p of CONFIGURED_PRICES) {
  const res = await fetch(`${baseUrl}/prices/${p.id}?include=product`, { headers });
  const json = await res.json().catch(() => null);
  console.log(
    p.tier,
    p.id,
    "-> HTTP",
    res.status,
    JSON.stringify({
      status: json?.data?.status ?? null,
      product_id: json?.data?.product_id ?? null,
      product_name: json?.data?.product?.name ?? null,
      product_status: json?.data?.product?.status ?? null,
      billing_cycle: json?.data?.billing_cycle ?? null,
      unit_price: json?.data?.unit_price ?? null,
      error: json?.error
        ? { code: json.error.code, detail: json.error.detail }
        : undefined,
      request_id: json?.meta?.request_id ?? null,
    }),
  );
}

console.log("\n--- Listing active Sandbox products & prices in this account ---");
const prodRes = await fetch(`${baseUrl}/products?include=prices&per_page=20`, { headers });
const prodJson = await prodRes.json().catch(() => null);
if (!prodRes.ok) {
  console.log("GET /products -> HTTP", prodRes.status, JSON.stringify(prodJson?.error ?? prodJson));
} else {
  const summary = (prodJson?.data ?? []).map((prod) => ({
    product_id: prod.id,
    name: prod.name,
    status: prod.status,
    prices: (prod.prices ?? []).map((pr) => ({
      price_id: pr.id,
      description: pr.description ?? pr.name ?? null,
      status: pr.status,
      billing_cycle: pr.billing_cycle,
      unit_price: pr.unit_price,
    })),
  }));
  console.log(JSON.stringify(summary, null, 2));
}
