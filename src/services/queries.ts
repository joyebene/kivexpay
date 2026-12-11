import { Types } from "mongoose";
import { Transaction, TX_TYPES } from "@/models/Transaction";
import { User } from "@/models/User";
import { escapeRegex } from "@/lib/utils/api";

type Doc = { _id: Types.ObjectId; reference: string; type: string; status: string; fundingSource?: string | null; withdrawalRestricted?: boolean | null; sender?: Types.ObjectId | null; recipient?: Types.ObjectId | null; amount: number; fee: number; currency: string; description?: string | null; createdAt?: Date; completedAt?: Date | null };

export function txLabel(type: string, direction?: "debit" | "credit") {
  switch (type) {
    case "funding": return "Deposit via Stripe";
    case "transfer": return direction === "debit" ? "Funds sent to KivexPay user" : "Funds received from KivexPay user";
    case "admin_credit": return "Funds credited by KivexPay Administration";
    case "withdrawal": return "Withdrawal";
    case "refund": return "Refund";
    case "reversal": return "Reversal";
    case "fee": return "Fee";
    default: return "Adjustment";
  }
}

export async function serializeTransactions(docs: Doc[], viewerId?: Types.ObjectId) {
  const ids = [...new Set(docs.flatMap((d) => [d.sender, d.recipient]).filter(Boolean).map(String))];
  const users = await User.find({ _id: { $in: ids } }).select("firstName lastName username accountId").lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const nm = (id?: Types.ObjectId | null) => { const u = id ? byId.get(String(id)) : null; return u ? { name: `${u.firstName} ${u.lastName.charAt(0)}.`, username: u.username, accountId: u.accountId } : null; };
  return docs.map((d) => {
    const direction = viewerId ? (d.sender && String(d.sender) === String(viewerId) ? "debit" : "credit") : undefined;
    const label = txLabel(d.type, direction);
    return { id: d._id, reference: d.reference, type: d.type, label, status: d.status, direction, sender: nm(d.sender), recipient: nm(d.recipient), amount: d.amount, fee: d.fee, currency: d.currency, fundingSource: d.fundingSource ?? null, withdrawalRestricted: d.withdrawalRestricted ?? null, description: d.description, createdAt: d.createdAt, completedAt: d.completedAt };
  });
}

/** Builds a safe, injection-proof filter from query params. */
export function transactionFilter(sp: URLSearchParams, base: Record<string, unknown>) {
  const f: Record<string, unknown> = { ...base };
  const type = sp.get("type");
  const status = sp.get("status");
  if (type && (TX_TYPES as readonly string[]).includes(type)) f.type = type;
  if (status && ["pending", "processing", "successful", "failed", "cancelled", "reversed"].includes(status)) f.status = status;
  const currency = sp.get("currency");
  if (currency && ["USD", "GBP", "EUR"].includes(currency)) f.currency = currency;
  const source = sp.get("fundingSource");
  if (source && ["PERSONAL", "KIVEXPAY"].includes(source)) f.fundingSource = source;
  const from = sp.get("from"); const to = sp.get("to");
  if (from || to) {
    const range: Record<string, Date> = {};
    if (from && !Number.isNaN(Date.parse(from))) range.$gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) range.$lte = new Date(new Date(to).getTime() + 86400_000 - 1);
    if (Object.keys(range).length) f.createdAt = range;
  }
  const q = sp.get("q")?.trim();
  if (q) f.$and = [...((f.$and as unknown[]) ?? []), { $or: [{ reference: new RegExp(escapeRegex(q), "i") }, { description: new RegExp(escapeRegex(q), "i") }] }];
  return f;
}

export function sortSpec(sp: URLSearchParams): Record<string, 1 | -1> {
  const s = sp.get("sort");
  if (s === "amount_asc") return { amount: 1 };
  if (s === "amount_desc") return { amount: -1 };
  if (s === "oldest") return { createdAt: 1 };
  return { createdAt: -1 };
}

export const countTx = (f: Record<string, unknown>) => Transaction.countDocuments(f);
