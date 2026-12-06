import { NextResponse } from "next/server";
import { getMediaProvider } from "@/lib/providers/media";

const processedWebhookIds = new Set<string>();

export async function POST(request: Request) {
  const rawBody = await request.text();
  const authHeader = request.headers.get("authorization") ?? "";

  try {
    const provider = getMediaProvider();
    const verified = await provider.verifyWebhook(rawBody, authHeader);

    // Idempotent webhook processing
    if (processedWebhookIds.has(verified.id)) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }
    processedWebhookIds.add(verified.id);

    return NextResponse.json({
      ok: true,
      event: verified.event,
      eventId: verified.id,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid webhook signature" },
      { status: 401 }
    );
  }
}
