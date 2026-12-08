import {
  checkRateLimit,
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

export default async function handler(
  req: VercelRequestLike & { body?: FeedbackRequest },
  res: VercelResponseLike,
): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!checkRateLimit(req, res, { bucket: "feedback", limit: 10, windowMs: 60_000 })) {
    return;
  }

  const body = req.body ?? {};
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";
  if (!message) {
    res.status(400).json({ error: "Feedback message is required." });
    return;
  }

  res.status(200).json({
    ok: true,
    receivedAt: new Date().toISOString(),
    category: body.category ?? "improvement",
  });
}
