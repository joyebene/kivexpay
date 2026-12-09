import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { buildStatement } from "@/services/statement-service";

/** Lists the last 12 months with computed summaries (from ledger data). ?from&to returns a summary for a custom range. */
export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const sp = new URL(req.url).searchParams;
  if (sp.get("from") && sp.get("to")) {
    const s = await buildStatement(user._id, new Date(sp.get("from")!), new Date(sp.get("to")!));
    return { summary: { opening: s.opening, closing: s.closing, received: s.received, sent: s.sent, fees: s.fees, count: s.rows.length } };
  }
  const now = new Date();
  const months = await Promise.all(Array.from({ length: 12 }, async (_, i) => {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
    const s = await buildStatement(user._id, start, end);
    return { month: start.toISOString().slice(0, 7), from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10), opening: s.opening, closing: s.closing, received: s.received, sent: s.sent, count: s.rows.length };
  }));
  return { months };
});
