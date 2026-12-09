import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { getProvider } from "@/lib/payments";
import { handleProviderEvent } from "@/services/funding-service";
import { AppError } from "@/lib/utils/errors";
import { logger } from "@/lib/security/logger";

export const runtime = "nodejs";

/** Provider webhook. Signature is verified against the RAW body; events are de-duplicated by event id. */
export async function POST(req: Request) {
  const raw = await req.text();
  try {
    await connectDB();
    const provider = getProvider();
    let event;
    try {
      event = await provider.parseWebhook(raw, req.headers.get("stripe-signature") ?? req.headers.get("x-signature"));
    } catch {
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }
    const result = await handleProviderEvent(event, JSON.parse(raw));
    return NextResponse.json({ received: true, ...result });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("webhook error", { error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 }); // provider will retry
  }
}
