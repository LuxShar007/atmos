export interface FeedbackRequest {
  rating?: number;
  category?: "love" | "bug" | "improvement";
  message?: string;
  usage?: Record<string, unknown> | null;
  submittedAt?: string;
}

export default async function handler(
  req: { method?: string; body?: FeedbackRequest },
  res: { status: (code: number) => { json: (data: unknown) => void } },
): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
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
