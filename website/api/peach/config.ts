import { getPublicPeachConfig } from "../_lib/peachBackend";
import { getEnvFromProcess } from "../_lib/vercelAdapters";
import type { VercelRequestLike, VercelResponseLike } from "../_lib/vercelTypes";

export default function handler(req: VercelRequestLike, res: VercelResponseLike): void {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json(getPublicPeachConfig(getEnvFromProcess()));
}
