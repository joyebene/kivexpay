import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { processEmailQueue } from "@/lib/email/send";
import { env } from "@/config/env";
import { safeEqual } from "@/lib/security/crypto";

/** Retry processor for queued emails. Call from Vercel Cron with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  return NextResponse.json({ processed: await processEmailQueue() });
}
