import {
  checkRateLimit,
  enforceAllowedOrigin,
  sanitizePlainText,
  type VercelRequestLike,
  type VercelResponseLike,
} from "./_lib/vercelTypes.js";

export interface FeedbackRequest {
  rating?: number;
  category?: "love" | "bug" | "improvement";
  message?: string;
  usage?: Record<string, unknown> | null;
  submittedAt?: string;
}

const ALLOWED_CATEGORIES = new Set(["love", "bug", "improvement"]);

export default async function handler(
  req: VercelRequestLike & { body?: FeedbackRequest },
  res: VercelResponseLike,
): Promise<void> {
  if (!enforceAllowedOrigin(req, res)) {
    return;
  }
  if (req.method === "OPTIONS") {
    res.status(204).json({});
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "feedback", limit: 10, windowMs: 60_000 })) {
    return;
  }

  const body = req.body ?? {};
  const message = sanitizePlainText(body.message, 1000);
  if (!message) {
    res.status(400).json({ error: "Feedback message is required." });
    return;
  }

  const category =
    typeof body.category === "string" && ALLOWED_CATEGORIES.has(body.category)
      ? body.category
      : "improvement";

  res.status(200).json({
    ok: true,
    receivedAt: new Date().toISOString(),
    category,
  });
}
