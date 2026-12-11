import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Transaction } from "@/models/Transaction";
import { serializeTransactions } from "@/services/queries";
import { receiptPdf } from "@/lib/pdf";
import { notFound } from "@/lib/utils/errors";

export const runtime = "nodejs";

export const GET = api(async (_req, ctx) => {
  const { user } = await requireAuth();
  const { id } = await ctx.params;
  const q = Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { reference: id }] } : { reference: id };
  const tx = await Transaction.findOne({ $and: [q, { $or: [{ sender: user._id }, { recipient: user._id }] }] }).lean();
  if (!tx) throw notFound("Transaction not found");
  const [t] = await serializeTransactions([tx as never], user._id);
  const counterparty = t.direction === "debit" ? t.recipient?.name : t.sender?.name;
  const pdf = await receiptPdf({ customerName: `${user.firstName} ${user.lastName}`, reference: t.reference, type: t.label, status: t.status, amount: t.amount, fee: t.fee, direction: t.direction === "debit" ? "debit" : "credit", counterparty: counterparty ?? (t.type === "funding" ? "Card payment (via payment provider)" : "KivexPay"), description: t.description ?? undefined, date: tx.createdAt as Date, currency: (tx.currency ?? "USD") as "USD" | "GBP" | "EUR" });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="KivexPay-receipt-${t.reference}.pdf"`, "Cache-Control": "private, no-store" } });
});
