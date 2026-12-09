import mongoose, { type ClientSession, Types } from "mongoose";
import { Wallet } from "@/models/Wallet";
import { Transaction, type TransactionDoc } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Payment } from "@/models/Payment";
import { AppError, badRequest, conflict, notFound } from "@/lib/utils/errors";
import { newReference } from "@/lib/security/ids";
import { calculateFee } from "./fees";

export const SYSTEM_ACCOUNTS = {
  clearing: "system:funding_clearing",
  feeRevenue: "system:fee_revenue",
  adjustments: "system:adjustments",
} as const;

type Line = { account: string; wallet?: Types.ObjectId; direction: "debit" | "credit"; amount: number; balanceAfter?: number; memo?: string };

/** Throws unless total debits === total credits. The guard that keeps the books balanced. */
export function assertBalanced(lines: Pick<Line, "direction" | "amount">[]) {
  const d = lines.filter((l) => l.direction === "debit").reduce((s, l) => s + l.amount, 0);
  const c = lines.filter((l) => l.direction === "credit").reduce((s, l) => s + l.amount, 0);
  if (d !== c || d === 0) throw new Error(`Unbalanced ledger entry set: debits=${d} credits=${c}`);
}

async function writeEntries(tx: { _id: Types.ObjectId; reference: string }, lines: Line[], session: ClientSession, isReversal = false) {
  assertBalanced(lines);
  await LedgerEntry.insertMany(
    lines.map((l) => ({ ...l, transaction: tx._id, reference: tx.reference, isReversal })),
    { session },
  );
}

/** Atomic guarded debit: only succeeds if the wallet is active and has sufficient funds. */
async function debitWallet(walletId: Types.ObjectId, cents: number, session: ClientSession, opts: { allowInactive?: boolean } = {}) {
  const filter: Record<string, unknown> = { _id: walletId, availableBalance: { $gte: cents } };
  if (!opts.allowInactive) filter.status = "active";
  const w = await Wallet.findOneAndUpdate(filter, { $inc: { availableBalance: -cents, ledgerBalance: -cents } }, { returnDocument: "after", session });
  if (!w) throw new AppError(422, "Insufficient funds or wallet not permitted to send", "insufficient_funds");
  return w;
}

async function creditWallet(walletId: Types.ObjectId, cents: number, session: ClientSession, opts: { allowInactive?: boolean } = {}) {
  const filter: Record<string, unknown> = { _id: walletId };
  if (!opts.allowInactive) filter.status = { $in: ["active", "restricted"] }; // restricted wallets may still receive
  const w = await Wallet.findOneAndUpdate(filter, { $inc: { availableBalance: cents, ledgerBalance: cents } }, { returnDocument: "after", session });
  if (!w) throw new AppError(422, "Recipient wallet cannot receive funds", "recipient_unavailable");
  return w;
}

async function inTransaction<T>(fn: (s: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session)).then((r) => r as T);
  } finally {
    await session.endSession();
  }
}

function isDuplicateKey(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: number }).code === 11000;
}

/* ------------------------------- Funding -------------------------------- */

/**
 * Credits a wallet for a verified provider payment. Idempotent: calling twice credits once.
 * Must only be called after the provider (webhook / server-side retrieval) confirmed success.
 */
export async function creditFunding(paymentId: Types.ObjectId | string): Promise<{ transaction: TransactionDoc; alreadyProcessed: boolean }> {
  return inTransaction(async (session) => {
    // Atomic claim: only one caller can flip a not-yet-successful payment to successful.
    const payment = await Payment.findOneAndUpdate(
      { _id: paymentId, status: { $in: ["initiated", "pending", "processing"] } },
      { $set: { status: "successful", webhookStatus: "processed" }, $push: { logs: { event: "credited", detail: "Wallet credited after verified payment" } } },
      { returnDocument: "after", session },
    );
    if (!payment) {
      const existing = await Payment.findById(paymentId).session(session);
      if (!existing) throw notFound("Payment not found");
      if (existing.status === "successful" && existing.transaction) {
        const tx = await Transaction.findById(existing.transaction).session(session);
        return { transaction: tx as TransactionDoc, alreadyProcessed: true };
      }
      throw conflict(`Payment is ${existing.status} and cannot be credited`);
    }

    const [tx] = await Transaction.create(
      [{
        reference: newReference("FND"), type: "funding", status: "successful", recipient: payment.user, amount: payment.amount,
        fee: payment.fee, description: "Wallet funding", payment: payment._id, completedAt: new Date(),
      }],
      { session },
    );
    const wallet = await creditWallet(payment.wallet, payment.amount, session);
    const lines: Line[] = [
      { account: SYSTEM_ACCOUNTS.clearing, direction: "debit", amount: payment.amount + payment.fee, memo: "Provider settlement" },
      { account: `wallet:${wallet.walletId}`, wallet: wallet._id, direction: "credit", amount: payment.amount, balanceAfter: wallet.availableBalance, memo: "Wallet funding" },
    ];
    if (payment.fee > 0) lines.push({ account: SYSTEM_ACCOUNTS.feeRevenue, direction: "credit", amount: payment.fee, memo: "Funding fee" });
    await writeEntries(tx, lines, session);
    payment.transaction = tx._id;
    payment.reconciliationStatus = "reconciled";
    await payment.save({ session });
    return { transaction: tx as unknown as TransactionDoc, alreadyProcessed: false };
  });
}

/* ------------------------------- Transfers ------------------------------ */

export type TransferInput = {
  senderUserId: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  amountCents: number;
  description?: string;
  idempotencyKey?: string;
};

export async function executeTransfer(input: TransferInput): Promise<{ transaction: TransactionDoc; duplicate: boolean }> {
  const { senderUserId, recipientUserId, amountCents, description, idempotencyKey } = input;
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw badRequest("Amount must be a positive number of cents");
  if (senderUserId.equals(recipientUserId)) throw badRequest("You cannot send money to yourself", "self_transfer");

  if (idempotencyKey) {
    const prior = await Transaction.findOne({ sender: senderUserId, idempotencyKey });
    if (prior) return { transaction: prior as unknown as TransactionDoc, duplicate: true };
  }
  const fee = await calculateFee("transfer", amountCents);
  const total = amountCents + fee;

  try {
    const transaction = await inTransaction(async (session) => {
      // NOTE: operations inside one transaction session must run sequentially (never Promise.all).
      const senderWallet = await Wallet.findOne({ user: senderUserId }).session(session);
      const recipientWallet = await Wallet.findOne({ user: recipientUserId }).session(session);
      if (!senderWallet) throw notFound("Sender wallet not found");
      if (!recipientWallet) throw notFound("Recipient wallet not found");

      const [tx] = await Transaction.create(
        [{
          reference: newReference("TRF"), idempotencyKey, type: "transfer", status: "successful", sender: senderUserId,
          recipient: recipientUserId, amount: amountCents, fee, description, completedAt: new Date(),
        }],
        { session },
      );
      const sw = await debitWallet(senderWallet._id, total, session);
      const rw = await creditWallet(recipientWallet._id, amountCents, session);
      const lines: Line[] = [
        { account: `wallet:${sw.walletId}`, wallet: sw._id, direction: "debit", amount: total, balanceAfter: sw.availableBalance, memo: "Transfer sent" },
        { account: `wallet:${rw.walletId}`, wallet: rw._id, direction: "credit", amount: amountCents, balanceAfter: rw.availableBalance, memo: "Transfer received" },
      ];
      if (fee > 0) lines.push({ account: SYSTEM_ACCOUNTS.feeRevenue, direction: "credit", amount: fee, memo: "Transfer fee" });
      await writeEntries(tx, lines, session);
      return tx as unknown as TransactionDoc;
    });
    return { transaction, duplicate: false };
  } catch (e) {
    if (isDuplicateKey(e) && idempotencyKey) {
      const prior = await Transaction.findOne({ sender: senderUserId, idempotencyKey });
      if (prior) return { transaction: prior as unknown as TransactionDoc, duplicate: true };
    }
    throw e;
  }
}

/* ------------------------------- Reversals ------------------------------ */

/** Reverses a successful transfer or funding with mirrored entries. Original rows are never edited/deleted. */
export async function reverseTransaction(transactionId: Types.ObjectId | string, reason: string): Promise<TransactionDoc> {
  return inTransaction(async (session) => {
    const original = await Transaction.findOneAndUpdate(
      { _id: transactionId, status: "successful", type: { $in: ["transfer", "funding"] } },
      { $set: { status: "reversed", failureReason: reason } },
      { returnDocument: "after", session },
    );
    if (!original) throw conflict("Only successful transfers or fundings that have not been reversed can be reversed");

    const entries = await LedgerEntry.find({ transaction: original._id, isReversal: false }).session(session);
    const [rev] = await Transaction.create(
      [{
        reference: newReference("REV"), type: "reversal", status: "successful", sender: original.recipient, recipient: original.sender,
        amount: original.amount, fee: 0, description: `Reversal of ${original.reference}: ${reason}`, reverses: original._id, completedAt: new Date(),
      }],
      { session },
    );
    const mirrored: Line[] = [];
    for (const e of entries) {
      const direction = e.direction === "debit" ? "credit" : "debit";
      let balanceAfter: number | undefined;
      if (e.wallet) {
        // Reversal of a credit is a debit and must not overdraw: that is what the guard enforces.
        const w = direction === "debit"
          ? await debitWallet(e.wallet, e.amount, session, { allowInactive: true })
          : await creditWallet(e.wallet, e.amount, session, { allowInactive: true });
        balanceAfter = w.availableBalance;
      }
      mirrored.push({ account: e.account, wallet: e.wallet ?? undefined, direction, amount: e.amount, balanceAfter, memo: `Reversal: ${reason}` });
    }
    await writeEntries(rev, mirrored, session, true);
    return rev as unknown as TransactionDoc;
  });
}

/* ------------------------------- Adjustments ---------------------------- */

/** Controlled, audited adjustment. Caller (service) must have verified permission and written the audit log. */
export async function postAdjustment(opts: { walletId: Types.ObjectId | string; direction: "credit" | "debit"; amountCents: number; reason: string }) {
  if (!Number.isInteger(opts.amountCents) || opts.amountCents <= 0) throw badRequest("Invalid amount");
  if (opts.reason.trim().length < 10) throw badRequest("A detailed reason (min 10 characters) is required");
  return inTransaction(async (session) => {
    const wallet = await Wallet.findById(opts.walletId).session(session);
    if (!wallet) throw notFound("Wallet not found");
    const [tx] = await Transaction.create(
      [{
        reference: newReference("ADJ"), type: "adjustment", status: "successful",
        amount: opts.amountCents, description: `Adjustment: ${opts.reason}`, completedAt: new Date(),
      }],
      { session },
    );
    const w = opts.direction === "credit"
      ? await creditWallet(wallet._id, opts.amountCents, session, { allowInactive: true })
      : await debitWallet(wallet._id, opts.amountCents, session, { allowInactive: true });
    const lines: Line[] = [
      { account: `wallet:${w.walletId}`, wallet: w._id, direction: opts.direction, amount: opts.amountCents, balanceAfter: w.availableBalance, memo: opts.reason },
      { account: SYSTEM_ACCOUNTS.adjustments, direction: opts.direction === "credit" ? "debit" : "credit", amount: opts.amountCents, memo: opts.reason },
    ];
    await writeEntries(tx, lines, session);
    await Transaction.updateOne({ _id: tx._id }, { [opts.direction === "credit" ? "recipient" : "sender"]: w.user }, { session });
    return tx as unknown as TransactionDoc;
  });
}

/** Integrity check: wallet balance must equal the net of its ledger entries. */
export async function verifyWalletAgainstLedger(walletId: Types.ObjectId | string) {
  const wallet = await Wallet.findById(walletId);
  if (!wallet) throw notFound("Wallet not found");
  const rows = await LedgerEntry.aggregate([
    { $match: { wallet: wallet._id } },
    { $group: { _id: "$direction", total: { $sum: "$amount" } } },
  ]);
  const credits = rows.find((r) => r._id === "credit")?.total ?? 0;
  const debits = rows.find((r) => r._id === "debit")?.total ?? 0;
  return { ok: credits - debits === wallet.ledgerBalance && wallet.ledgerBalance === wallet.availableBalance, ledgerNet: credits - debits, wallet: wallet.ledgerBalance };
}
