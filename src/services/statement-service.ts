import { Types } from "mongoose";
import { Wallet } from "@/models/Wallet";
import type { Currency } from "@/lib/utils/money";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Transaction } from "@/models/Transaction";
import { statementPdf, type StatementData } from "@/lib/pdf";
import { badRequest, notFound } from "@/lib/utils/errors";
import { User } from "@/models/User";

/** Statements are computed purely from LedgerEntry rows for the customer's wallet. */
export async function buildStatement(userId: Types.ObjectId, from: Date, to: Date, currency: Currency = "USD"): Promise<StatementData> {
  if (!(from <= to)) throw badRequest("Start date must be before end date");
  if (to.getTime() - from.getTime() > 366 * 86400_000) throw badRequest("Statement range cannot exceed one year");
  const [wallet, user] = await Promise.all([Wallet.findOne({ user: userId, currency }), User.findById(userId)]);
  if (!wallet || !user) throw notFound("Wallet not found");
  const end = new Date(to.getTime() + 86400_000 - 1);

  const before = await LedgerEntry.aggregate([
    { $match: { wallet: wallet._id, createdAt: { $lt: from } } },
    { $group: { _id: "$direction", total: { $sum: "$amount" } } },
  ]);
  const opening = (before.find((r) => r._id === "credit")?.total ?? 0) - (before.find((r) => r._id === "debit")?.total ?? 0);

  const entries = await LedgerEntry.find({ wallet: wallet._id, createdAt: { $gte: from, $lte: end } }).sort({ createdAt: 1, _id: 1 }).lean();
  let running = opening, received = 0, sent = 0;
  const txIds = [...new Set(entries.map((e) => String(e.transaction)))];
  const txs = await Transaction.find({ _id: { $in: txIds } }).select("fee type sender").lean();
  const txMap = new Map(txs.map((t) => [String(t._id), t]));
  let fees = 0;
  const seenFee = new Set<string>();
  const rows = entries.map((e) => {
    running += e.direction === "credit" ? e.amount : -e.amount;
    if (e.direction === "credit") received += e.amount; else sent += e.amount;
    const t = txMap.get(String(e.transaction));
    if (e.direction === "debit" && t && t.fee > 0 && t.type === "transfer" && !seenFee.has(String(e.transaction)) && !e.isReversal) { fees += t.fee; seenFee.add(String(e.transaction)); }
    if (e.direction === "credit" && t?.type === "funding") { /* funding fee is paid at the provider, not from wallet balance */ }
    return { date: e.createdAt as Date, reference: e.reference, memo: e.memo ?? "", debit: e.direction === "debit" ? e.amount : 0, credit: e.direction === "credit" ? e.amount : 0, balance: running };
  });
  return { customerName: `${user.firstName} ${user.lastName}`, accountId: user.accountId, walletId: wallet.walletId, currency, from, to, opening, closing: running, received, sent, fees, rows };
}

export const generateStatementPdf = async (userId: Types.ObjectId, from: Date, to: Date, currency: Currency = "USD") => statementPdf(await buildStatement(userId, from, to, currency));
