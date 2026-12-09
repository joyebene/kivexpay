import { api, body, limit } from "@/lib/utils/api";
import { statementSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { generateStatementPdf } from "@/services/statement-service";
import { badRequest } from "@/lib/utils/errors";

export const runtime = "nodejs";

export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "statement", 20, 3600_000, String(user._id));
  const { from, to } = await body(req, statementSchema);
  const f = new Date(from), t = new Date(to);
  if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime())) throw badRequest("Invalid dates");
  const pdf = await generateStatementPdf(user._id, f, t);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="KivexPay-statement-${from}-to-${to}.pdf"`, "Cache-Control": "private, no-store" } });
});
