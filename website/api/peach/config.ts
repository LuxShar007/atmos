import { getPublicPeachConfig } from "../_lib/peachBackend.js";
import { getEnvFromProcess, LiveKeygenAdminGateway } from "../_lib/vercelAdapters.js";
import {
  getHeader,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_lib/vercelTypes.js";

function resolveVercelCountryCode(headers: Record<string, string | string[] | undefined>): string | null {
  const raw = getHeader(headers, "x-vercel-ip-country").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(raw) || raw === "XX" || raw === "T1") {
    return null;
  }
  return raw;
}

let policyCheckCache: { expiresAt: number; result: boolean } | null = null;
let policyCheckInFlight: Promise<boolean> | null = null;

async function checkAndRepairPeachPolicies(env: ReturnType<typeof getEnvFromProcess>): Promise<boolean | null> {
  const required = [
    env.KEYGEN_ACCOUNT_ID,
    env.KEYGEN_ADMIN_TOKEN,
    env.KEYGEN_POLICY_PEACH_1_DEVICE,
    env.KEYGEN_POLICY_PEACH_3_DEVICES,
    env.KEYGEN_POLICY_PEACH_5_DEVICES,
  ];
  if (required.some((value) => !value?.trim())) return null;

  if (policyCheckCache && policyCheckCache.expiresAt > Date.now()) {
    return policyCheckCache.result;
  }
  if (policyCheckInFlight) return policyCheckInFlight;

  policyCheckInFlight = (async () => {
    try {
      const keygen = new LiveKeygenAdminGateway(env.KEYGEN_ACCOUNT_ID!, env.KEYGEN_ADMIN_TOKEN!, {
        PEACH_1_DEVICE: env.KEYGEN_POLICY_PEACH_1_DEVICE!,
        PEACH_3_DEVICES: env.KEYGEN_POLICY_PEACH_3_DEVICES!,
        PEACH_5_DEVICES: env.KEYGEN_POLICY_PEACH_5_DEVICES!,
      });
      await keygen.ensurePeachPoliciesLicenseAuthentication();
      policyCheckCache = { expiresAt: Date.now() + 5 * 60 * 1000, result: true };
      return true;
    } catch (error) {
      console.error("[Atmos Peach] Keygen policy authentication preflight failed.", error);
      policyCheckCache = { expiresAt: Date.now() + 60 * 1000, result: false };
      return false;
    } finally {
      policyCheckInFlight = null;
    }
  })();

  return policyCheckInFlight;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const env = getEnvFromProcess();
  const licenseKeyAuthenticationReady = await checkAndRepairPeachPolicies(env);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    ...getPublicPeachConfig(env),
    licenseKeyAuthenticationReady,
    countryCode: resolveVercelCountryCode(req.headers),
  });
}
