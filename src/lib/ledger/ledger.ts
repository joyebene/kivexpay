import mongoose, { type ClientSession, Types } from "mongoose";
import { Wallet } from "@/models/Wallet";
import { Transaction, type TransactionDoc, type FundingSource } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Payment } from "@/models/Payment";
import { Withdrawal, type WithdrawalDoc } from "@/models/Withdrawal";
import { AppError, badRequest, conflict, notFound } from "@/lib/utils/errors";
import { newReference, newWalletId } from "@/lib/security/ids";
import { CURRENCIES, type Currency, isCurrency } from "@/lib/utils/money";
import { WITHDRAWAL_RESTRICTED_MESSAGE, WITHDRAWAL_RESTRICTED_TITLE } from "@/lib/wallet/messages";
import { calculateFee } from "./fees";

export const SYSTEM_ACCOUNTS = {
  clearing: "system:funding_clearing",
  feeRevenue: "system:fee_revenue",
  adjustments: "system:adjustments",
  adminFunding: "system:admin_funding",
  withdrawals: "system:withdrawals",
  payouts: "system:payout_settlement",
} as const;

/** Upper bound for a single administrator credit (minor units): 1,000,000.00 in the wallet's currency. */
export const ADMIN_CREDIT_MAX_MINOR = 100_000_000;

type Line = { account: string; wallet?: Types.ObjectId; direction: "debit" | "credit"; amount: number; balanceAfter?: number; memo?: string; fundingSource?: FundingSource };

/** Throws unless total debits === total credits. The guard that keeps the books balanced. */
export function assertBalanced(lines: Pick<Line, "direction" | "amount">[]) {
  const d = lines.filter((l) => l.direction === "debit").reduce((s, l) => s + l.amount, 0);
  const c = lines.filter((l) => l.direction === "credit").reduce((s, l) => s + l.amount, 0);
  if (d !== c || d === 0) throw new Error(`Unbalanced ledger entry set: debits=${d} credits=${c}`);
}

async function writeEntries(tx: { _id: Types.ObjectId; reference: string }, lines: Line[], currency: Currency, session: ClientSession, isReversal = false) {
  assertBalanced(lines);
  await LedgerEntry.insertMany(
    lines.map((l) => ({ ...l, currency, transaction: tx._id, reference: tx.reference, isReversal })),
    { session },
  );
}

/* ------------------------------- Wallet primitives ---------------------- */

const bucketField = (b: FundingSource) => (b === "PERSONAL" ? "personalBalance" : "kivexPayBalance");
type WalletRef = { _id: Types.ObjectId; walletId: string; user: Types.ObjectId; currency: Currency };
export type DebitSplit = { wallet: WalletRef & { availableBalance: number }; personal: number; kivexPay: number };

const parseCurrency = (c: unknown): Currency => { if (!isCurrency(c)) throw badRequest("Unsupported currency", "unsupported_currency"); return c; };

/** Returns the user's wallet for a currency, creating it (zero balance) on first use. Call OUTSIDE a transaction session. */
export async function ensureWallet(userId: Types.ObjectId, currency: Currency) {
  const wallet = await Wallet.findOneAndUpdate(
    { user: userId, currency },
    { $setOnInsert: { walletId: newWalletId(), user: userId, currency } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return wallet;
}

export async function ensureAllWallets(userId: Types.ObjectId) {
  for (const c of CURRENCIES) await ensureWallet(userId, c);
}

/** Credits one bucket. Total balance is always moved together with the bucket so the invariant holds. */
async function creditBucket(walletId: Types.ObjectId, bucket: FundingSource, cents: number, session: ClientSession, opts: { allowInactive?: boolean } = {}) {
  const filter: Record<string, unknown> = { _id: walletId };
  if (!opts.allowInactive) filter.status = { $in: ["active", "restricted"] }; // restricted wallets may still receive
  const w = await Wallet.findOneAndUpdate(filter, { $inc: { [bucketField(bucket)]: cents, availableBalance: cents, ledgerBalance: cents } }, { returnDocument: "after", session });
  if (!w) throw new AppError(422, "Recipient wallet cannot receive funds", "recipient_unavailable");
  return w;
}

/** Atomic guarded debit of ONE specific bucket (used by withdrawals and reversals). */
async function debitBucket(walletId: Types.ObjectId, bucket: FundingSource, cents: number, session: ClientSession, opts: { allowInactive?: boolean } = {}) {
  const filter: Record<string, unknown> = { _id: walletId, [bucketField(bucket)]: { $gte: cents } };
  if (!opts.allowInactive) filter.status = "active";
  const w = await Wallet.findOneAndUpdate(filter, { $inc: { [bucketField(bucket)]: -cents, availableBalance: -cents, ledgerBalance: -cents } }, { returnDocument: "after", session });
  if (!w) throw new AppError(422, "Insufficient funds or wallet not permitted to send", "insufficient_funds");
  return w;
}

/**
 * Atomic spend: debits KivexPay funds first, then personal funds, in ONE database operation (aggregation-pipeline update),
 * so concurrent spends can never overspend either bucket. The split is derived from the returned pre-image.
 */
async function debitAllocated(walletId: Types.ObjectId, cents: number, session: ClientSession, opts: { allowInactive?: boolean } = {}): Promise<DebitSplit> {
  const kp = { $ifNull: ["$kivexPayBalance", 0] };
  const pb = { $ifNull: ["$personalBalance", 0] };
  const kivexTaken = { $min: [kp, cents] };
  const filter: Record<string, unknown> = { _id: walletId, $expr: { $gte: [{ $add: [pb, kp] }, cents] } };
  if (!opts.allowInactive) filter.status = "active";
  const before = await Wallet.findOneAndUpdate(
    filter,
    [{ $set: {
      kivexPayBalance: { $subtract: [kp, kivexTaken] },
      personalBalance: { $subtract: [pb, { $subtract: [cents, kivexTaken] }] },
      availableBalance: { $subtract: ["$availableBalance", cents] },
      ledgerBalance: { $subtract: ["$ledgerBalance", cents] },
      updatedAt: "$$NOW",
    } }],
    { returnDocument: "before", session, updatePipeline: true },
  );
  if (!before) throw new AppError(422, "Insufficient funds or wallet not permitted to send", "insufficient_funds");
  const kivexPay = Math.min(before.kivexPayBalance ?? 0, cents);
  return { wallet: { _id: before._id, walletId: before.walletId, user: before.user, currency: before.currency as Currency, availableBalance: before.availableBalance - cents }, kivexPay, personal: cents - kivexPay };
}

/** Ledger lines for an allocated debit (one line per bucket actually touched). */
function debitLines(split: DebitSplit, memo: string): Line[] {
  const startAvail = split.wallet.availableBalance + split.kivexPay + split.personal;
  const lines: Line[] = [];
  let running = startAvail;
  for (const [bucket, amt] of [["KIVEXPAY", split.kivexPay], ["PERSONAL", split.personal]] as const) {
    if (amt <= 0) continue;
    running -= amt;
    lines.push({ account: `wallet:${split.wallet.walletId}`, wallet: split.wallet._id, direction: "debit", amount: amt, balanceAfter: running, memo, fundingSource: bucket });
  }
  return lines;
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
 * Credits the PERSONAL bucket for a verified provider payment. Idempotent: calling twice credits once.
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
    const currency = parseCurrency(payment.currency ?? "USD");

    const [tx] = await Transaction.create(
      [{
        reference: newReference("FND"), type: "funding", status: "successful", recipient: payment.user, amount: payment.amount, currency,
        fee: payment.fee, description: "Wallet funding", payment: payment._id, completedAt: new Date(), fundingSource: "PERSONAL", withdrawalRestricted: false,
      }],
      { session },
    );
    const wallet = await creditBucket(payment.wallet, "PERSONAL", payment.amount, session);
    if (wallet.currency !== currency) throw new AppError(422, "Payment currency does not match the wallet currency", "currency_mismatch");
    const lines: Line[] = [
      { account: SYSTEM_ACCOUNTS.clearing, direction: "debit", amount: payment.amount + payment.fee, memo: "Provider settlement" },
      { account: `wallet:${wallet.walletId}`, wallet: wallet._id, direction: "credit", amount: payment.amount, balanceAfter: wallet.availableBalance, memo: "Wallet funding", fundingSource: "PERSONAL" },
    ];
    if (payment.fee > 0) lines.push({ account: SYSTEM_ACCOUNTS.feeRevenue, direction: "credit", amount: payment.fee, memo: "Funding fee" });
    await writeEntries(tx, lines, currency, session);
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
  currency?: Currency;
  description?: string;
  idempotencyKey?: string;
  /** If a caller targets a specific recipient wallet, it must be in the same currency (no silent FX). */
  recipientWalletId?: Types.ObjectId;
};

/**
 * Internal transfer, same currency only. Sender is debited KivexPay-funds-first; the recipient ALWAYS receives the full
 * amount as KIVEXPAY (restricted) funds, so restricted money can circulate but can never become withdrawable.
 */
export async function executeTransfer(input: TransferInput): Promise<{ transaction: TransactionDoc; duplicate: boolean }> {
  const { senderUserId, recipientUserId, amountCents, description, idempotencyKey } = input;
  const currency = parseCurrency(input.currency ?? "USD");
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw badRequest("Amount must be a positive number of minor units");
  if (senderUserId.equals(recipientUserId)) throw badRequest("You cannot send money to yourself", "self_transfer");

  if (idempotencyKey) {
    const prior = await Transaction.findOne({ sender: senderUserId, idempotencyKey });
    if (prior) return { transaction: prior as unknown as TransactionDoc, duplicate: true };
  }
  const fee = await calculateFee("transfer", amountCents);
  const total = amountCents + fee;

  await ensureWallet(senderUserId, currency);
  await ensureWallet(recipientUserId, currency);

  try {
    const transaction = await inTransaction(async (session) => {
      // NOTE: operations inside one transaction session must run sequentially (never Promise.all).
      const senderWallet = await Wallet.findOne({ user: senderUserId, currency }).session(session);
      const recipientWallet = input.recipientWalletId
        ? await Wallet.findById(input.recipientWalletId).session(session)
        : await Wallet.findOne({ user: recipientUserId, currency }).session(session);
      if (!senderWallet) throw notFound("Sender wallet not found");
      if (!recipientWallet || !recipientWallet.user.equals(recipientUserId)) throw notFound("Recipient wallet not found");
      if (recipientWallet.currency !== senderWallet.currency) throw new AppError(422, "Cross-currency transfers are not supported", "cross_currency_unsupported");

      const split = await debitAllocated(senderWallet._id, total, session);
      const rw = await creditBucket(recipientWallet._id, "KIVEXPAY", amountCents, session);
      const [tx] = await Transaction.create(
        [{
          reference: newReference("TRF"), idempotencyKey, type: "transfer", status: "successful", sender: senderUserId, recipient: recipientUserId,
          amount: amountCents, fee, currency, description, completedAt: new Date(), fundingSource: "KIVEXPAY", withdrawalRestricted: true,
          allocation: { personal: split.personal, kivexPay: split.kivexPay },
        }],
        { session },
      );
      const lines: Line[] = [
        ...debitLines(split, "Transfer sent"),
        { account: `wallet:${rw.walletId}`, wallet: rw._id, direction: "credit", amount: amountCents, balanceAfter: rw.availableBalance, memo: "Transfer received", fundingSource: "KIVEXPAY" },
      ];
      if (fee > 0) lines.push({ account: SYSTEM_ACCOUNTS.feeRevenue, direction: "credit", amount: fee, memo: "Transfer fee" });
      await writeEntries(tx, lines, currency, session);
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

/* ------------------------------- Admin credit --------------------------- */

export type AdminCreditInput = {
  actorId: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  currency: Currency;
  amountCents: number;
  reason: string;
  idempotencyKey: string;
  reviewNote?: string;
};

/**
 * Administrator funds a user. Credits KIVEXPAY (restricted) funds only, balanced against system:admin_funding.
 * Works for recipients with a zero balance and no history. Idempotent per (actor, key).
 */
export async function creditByAdmin(input: AdminCreditInput): Promise<{ transaction: TransactionDoc; duplicate: boolean }> {
  const currency = parseCurrency(input.currency);
  const { actorId, recipientUserId, amountCents, idempotencyKey } = input;
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw badRequest("Amount must be a positive number of minor units");
  if (amountCents > ADMIN_CREDIT_MAX_MINOR) throw badRequest("Amount exceeds the maximum allowed for a single administrator credit", "above_max");
  const reason = input.reason.trim();
  if (reason.length < 10 || reason.length > 200) throw badRequest("A reason of 10 to 200 characters is required");
  if (idempotencyKey.length < 8) throw badRequest("Idempotency key is required");
  const scopedKey = `adm:${actorId}:${idempotencyKey}`;

  const existing = async () => {
    const prior = await Transaction.findOne({ idempotencyKey: scopedKey, type: "admin_credit" });
    if (!prior) return null;
    if (!prior.recipient?.equals(recipientUserId) || prior.amount !== amountCents || prior.currency !== currency) throw conflict("This idempotency key was already used for a different credit", "idempotency_conflict");
    return { transaction: prior as unknown as TransactionDoc, duplicate: true };
  };
  const dup = await existing();
  if (dup) return dup;

  await ensureWallet(recipientUserId, currency);
  try {
    const transaction = await inTransaction(async (session) => {
      const wallet = await Wallet.findOne({ user: recipientUserId, currency }).session(session);
      if (!wallet) throw notFound("Recipient wallet not found");
      const w = await creditBucket(wallet._id, "KIVEXPAY", amountCents, session);
      const [tx] = await Transaction.create(
        [{
          reference: newReference("ADC"), idempotencyKey: scopedKey, type: "admin_credit", status: "successful", recipient: recipientUserId, initiatedBy: actorId,
          amount: amountCents, fee: 0, currency, description: reason, completedAt: new Date(), fundingSource: "KIVEXPAY", withdrawalRestricted: true,
        }],
        { session },
      );
      await writeEntries(tx, [
        { account: SYSTEM_ACCOUNTS.adminFunding, direction: "debit", amount: amountCents, memo: reason },
        { account: `wallet:${w.walletId}`, wallet: w._id, direction: "credit", amount: amountCents, balanceAfter: w.availableBalance, memo: "Credited by KivexPay Administration", fundingSource: "KIVEXPAY" },
      ], currency, session);
      return tx as unknown as TransactionDoc;
    });
    return { transaction, duplicate: false };
  } catch (e) {
    if (isDuplicateKey(e)) { const d = await existing(); if (d) return d; }
    throw e;
  }
}

/* ------------------------------- Reversals ------------------------------ */

/**
 * Reverses a successful transfer, funding or admin credit with mirrored entries (same buckets, same currency).
 * Original rows are never edited/deleted. Fails (and rolls back) if the money has already been spent.
 */
export async function reverseTransaction(transactionId: Types.ObjectId | string, reason: string, actorId?: Types.ObjectId): Promise<TransactionDoc> {
  return inTransaction(async (session) => {
    const original = await Transaction.findOneAndUpdate(
      { _id: transactionId, status: "successful", type: { $in: ["transfer", "funding", "admin_credit"] } },
      { $set: { status: "reversed", failureReason: reason } },
      { returnDocument: "after", session },
    );
    if (!original) throw conflict("Only successful transfers, fundings or admin credits that have not been reversed can be reversed");

    const currency = parseCurrency(original.currency ?? "USD");
    const entries = await LedgerEntry.find({ transaction: original._id, isReversal: false }).session(session);
    const [rev] = await Transaction.create(
      [{
        reference: newReference("REV"), type: "reversal", status: "successful", sender: original.recipient, recipient: original.sender, initiatedBy: actorId,
        amount: original.amount, fee: 0, currency, description: `Reversal of ${original.reference}: ${reason}`.slice(0, 200), reverses: original._id, completedAt: new Date(),
      }],
      { session },
    );
    const mirrored: Line[] = [];
    // Debits first would be wrong for atomicity of guards only in failure cases; any failure aborts the whole transaction.
    for (const e of entries) {
      const direction = e.direction === "debit" ? "credit" : "debit";
      let balanceAfter: number | undefined;
      let bucket: FundingSource | undefined;
      if (e.wallet) {
        // Pre-migration entries carry no bucket: funding was personal, everything else is restricted.
        bucket = (e.fundingSource as FundingSource | undefined) ?? (original.type === "funding" ? "PERSONAL" : "KIVEXPAY");
        const w = direction === "debit"
          ? await debitBucket(e.wallet, bucket, e.amount, session, { allowInactive: true })
          : await creditBucket(e.wallet, bucket, e.amount, session, { allowInactive: true });
        balanceAfter = w.availableBalance;
      }
      mirrored.push({ account: e.account, wallet: e.wallet ?? undefined, direction, amount: e.amount, balanceAfter, memo: `Reversal: ${reason}`, fundingSource: bucket });
    }
    await writeEntries(rev, mirrored, currency, session, true);
    return rev as unknown as TransactionDoc;
  });
}

/* ------------------------------- Adjustments ---------------------------- */

/**
 * Controlled, audited adjustment. Caller (service) must have verified permission and written the audit log.
 * Conservative classification: credits are KIVEXPAY (restricted); debits take KivexPay funds first.
 */
export async function postAdjustment(opts: { walletId: Types.ObjectId | string; direction: "credit" | "debit"; amountCents: number; reason: string }) {
  if (!Number.isInteger(opts.amountCents) || opts.amountCents <= 0) throw badRequest("Invalid amount");
  if (opts.reason.trim().length < 10) throw badRequest("A detailed reason (min 10 characters) is required");
  return inTransaction(async (session) => {
    const wallet = await Wallet.findById(opts.walletId).session(session);
    if (!wallet) throw notFound("Wallet not found");
    const currency = parseCurrency(wallet.currency);
    const [tx] = await Transaction.create(
      [{
        reference: newReference("ADJ"), type: "adjustment", status: "successful", amount: opts.amountCents, currency,
        description: `Adjustment: ${opts.reason}`.slice(0, 200), completedAt: new Date(),
      }],
      { session },
    );
    const lines: Line[] = [];
    let userId: Types.ObjectId;
    if (opts.direction === "credit") {
      const w = await creditBucket(wallet._id, "KIVEXPAY", opts.amountCents, session, { allowInactive: true });
      userId = w.user;
      lines.push({ account: `wallet:${w.walletId}`, wallet: w._id, direction: "credit", amount: opts.amountCents, balanceAfter: w.availableBalance, memo: opts.reason, fundingSource: "KIVEXPAY" });
    } else {
      const split = await debitAllocated(wallet._id, opts.amountCents, session, { allowInactive: true });
      userId = split.wallet.user;
      lines.push(...debitLines(split, opts.reason));
    }
    lines.push({ account: SYSTEM_ACCOUNTS.adjustments, direction: opts.direction === "credit" ? "debit" : "credit", amount: opts.amountCents, memo: opts.reason });
    await writeEntries(tx, lines, currency, session);
    await Transaction.updateOne({ _id: tx._id }, { [opts.direction === "credit" ? "recipient" : "sender"]: userId }, { session });
    return tx as unknown as TransactionDoc;
  });
}

/* ------------------------------- Withdrawals ---------------------------- */

export function restrictedWithdrawalError() {
  return new AppError(422, WITHDRAWAL_RESTRICTED_MESSAGE, "withdrawal_restricted", { title: WITHDRAWAL_RESTRICTED_TITLE });
}

/** Decides which customer-facing rejection applies. Only the personal bucket is ever considered eligible. */
export function withdrawalRejection(w: { personalBalance?: number | null; kivexPayBalance?: number | null; availableBalance: number }, cents: number) {
  const personal = w.personalBalance ?? 0;
  const restricted = w.kivexPayBalance ?? 0;
  if (cents > personal && restricted > 0) return restrictedWithdrawalError();
  return new AppError(422, "Insufficient funds for this withdrawal", "insufficient_funds");
}

export type WithdrawalRequestInput = {
  userId: Types.ObjectId;
  currency: Currency;
  amountCents: number;
  payoutLabel: string;
  payoutDetailsEnc: string;
  idempotencyKey: string;
  reviewNote?: string;
};

/**
 * Requests a withdrawal from the PERSONAL bucket. Funds are debited immediately, but the withdrawal is created in a "pending" state.
 * The actual payout is handled by an external process (e.g., an admin review or an automated payout service).
 * Idempotent: calling twice with the same key returns the same pending withdrawal.
 * The atomic guard ensures that funds are only debited if available,
 * and the guard is part of the atomic update, so concurrent requests cannot overspend.
 */

export async function requestWithdrawal(input: {
  userId: Types.ObjectId;
  currency: Currency;
  amountCents: number;
  payoutLabel: string;
  payoutDetailsEnc: string;
  idempotencyKey: string;
  reviewNote?: string;
}): Promise<{
  withdrawal: WithdrawalDoc;
  transaction: TransactionDoc;
  duplicate: boolean;
}> {
  const {
    userId,
    currency,
    amountCents,
    payoutLabel,
    payoutDetailsEnc,
    idempotencyKey,
    reviewNote,
  } = input;

  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw badRequest("Amount must be a positive number of minor units");
  }

  if (!idempotencyKey?.trim()) {
    throw badRequest("An idempotency key is required");
  }

  // Ensure the wallet exists before beginning the transaction.
  await ensureWallet(userId, currency);

  const findPrior = async (session?: any) => {
    const query = Withdrawal.findOne({
      user: userId,
      idempotencyKey,
    });

    if (session) query.session(session);

    const withdrawal = await query;

    if (!withdrawal) return null;

    const transaction = await Transaction.findById(
      withdrawal.transaction
    ).session(session ?? null);

    if (!transaction) {
      throw new Error("Withdrawal transaction record is missing");
    }

    return {
      withdrawal,
      transaction: transaction as unknown as TransactionDoc,
      duplicate: true,
    };
  };

  try {
    return await inTransaction(async (session) => {
      // Idempotency check inside the transaction.
      const prior = await findPrior(session);

      if (prior) return prior;

      const wallet = await Wallet.findOne({
        user: userId,
        currency,
      }).session(session);

      if (!wallet) {
        throw notFound("Wallet not found");
      }

      // Only personal funds can be withdrawn.
      const debited = await Wallet.findOneAndUpdate(
        {
          _id: wallet._id,
          user: userId,
          currency,
          status: "active",
          personalBalance: { $gte: amountCents },
        },
        {
          $inc: {
            personalBalance: -amountCents,
            availableBalance: -amountCents,
            ledgerBalance: -amountCents,
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );

      if (!debited) {
        const current = await Wallet.findById(wallet._id).session(session);

        if (current && current.status !== "active") {
          throw new AppError(
            403,
            "Your wallet cannot make withdrawals right now",
            "wallet_restricted"
          );
        }

        throw withdrawalRejection(
          current ?? wallet,
          amountCents
        );
      }

      const [tx] = await Transaction.create(
        [{
          reference: newReference("WDR"),
          idempotencyKey,
          reviewNote,
          type: "withdrawal",
          status: "pending",
          sender: userId,
          amount: amountCents,
          fee: 0,
          currency,
          description: "Withdrawal",
          fundingSource: "PERSONAL",
          allocation: {
            personal: amountCents,
            kivexPay: 0,
          },
        }],
        { session }
      );

      const [withdrawal] = await Withdrawal.create(
        [{
          reference: newReference("WDQ"),
          user: userId,
          wallet: wallet._id,
          transaction: tx._id,
          currency,
          amount: amountCents,
          payoutLabel,
          payoutDetailsEnc,
          idempotencyKey,
          reviewNote,
        }],
        { session }
      );

      await writeEntries(
        tx,
        [
          {
            account: `wallet:${debited.walletId}`,
            wallet: debited._id,
            direction: "debit",
            amount: amountCents,
            balanceAfter: debited.availableBalance,
            memo: "Withdrawal requested",
            fundingSource: "PERSONAL",
          },
          {
            account: SYSTEM_ACCOUNTS.withdrawals,
            direction: "credit",
            amount: amountCents,
            memo: "Withdrawal held for payout",
          },
        ],
        currency,
        session
      );

      return {
        withdrawal,
        transaction: tx as unknown as TransactionDoc,
        duplicate: false,
      };
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      const duplicate = await findPrior();

      if (duplicate) return duplicate;
    }

    throw error;
  }
}


/** Admin confirms the payout was sent: moves the held amount to payout settlement and finalises the transaction. */
export async function completeWithdrawal(withdrawalId: Types.ObjectId | string, actorId: Types.ObjectId, note?: string) {
  return inTransaction(async (session) => {
    const wd = await Withdrawal.findOneAndUpdate(
      { _id: withdrawalId, status: "pending" },
      { $set: { status: "completed", reviewedBy: actorId, reviewedAt: new Date(), reviewNote: note } },
      { returnDocument: "after", session },
    );
    if (!wd) throw conflict("Only pending withdrawals can be completed");
    const tx = await Transaction.findOneAndUpdate({ _id: wd.transaction, status: "pending" }, { $set: { status: "successful", completedAt: new Date() } }, { returnDocument: "after", session });
    if (!tx) throw conflict("Withdrawal transaction is not pending");
    await writeEntries(tx, [
      { account: SYSTEM_ACCOUNTS.withdrawals, direction: "debit", amount: wd.amount, memo: "Withdrawal paid out" },
      { account: SYSTEM_ACCOUNTS.payouts, direction: "credit", amount: wd.amount, memo: "Payout settlement" },
    ], parseCurrency(wd.currency), session);
    return { withdrawal: wd, transaction: tx as unknown as TransactionDoc };
  });
}

/** Admin rejects: the held amount returns to the PERSONAL bucket (it was personal when it left). */
export async function rejectWithdrawal(withdrawalId: Types.ObjectId | string, actorId: Types.ObjectId, note: string) {
  return inTransaction(async (session) => {
    const wd = await Withdrawal.findOneAndUpdate(
      { _id: withdrawalId, status: "pending" },
      { $set: { status: "rejected", reviewedBy: actorId, reviewedAt: new Date(), reviewNote: note } },
      { returnDocument: "after", session },
    );
    if (!wd) throw conflict("Only pending withdrawals can be rejected");
    const tx = await Transaction.findOneAndUpdate({ _id: wd.transaction, status: "pending" }, { $set: { status: "cancelled", failureReason: note, completedAt: new Date() } }, { returnDocument: "after", session });
    if (!tx) throw conflict("Withdrawal transaction is not pending");
    const w = await creditBucket(wd.wallet, "PERSONAL", wd.amount, session, { allowInactive: true });
    await writeEntries(tx, [
      { account: SYSTEM_ACCOUNTS.withdrawals, direction: "debit", amount: wd.amount, memo: `Withdrawal rejected: ${note}` },
      { account: `wallet:${w.walletId}`, wallet: w._id, direction: "credit", amount: wd.amount, balanceAfter: w.availableBalance, memo: "Withdrawal returned", fundingSource: "PERSONAL" },
    ], parseCurrency(wd.currency), session, true);
    return { withdrawal: wd, transaction: tx as unknown as TransactionDoc };
  });
}

/* ------------------------------- Integrity ------------------------------ */

/**
 * Integrity check: wallet balances must equal the net of their ledger entries — in total AND per funding bucket —
 * and the total must equal personal + KivexPay.
 */
export async function verifyWalletAgainstLedger(walletId: Types.ObjectId | string) {
  const wallet = await Wallet.findById(walletId);
  if (!wallet) throw notFound("Wallet not found");
  const rows = await LedgerEntry.aggregate([
    { $match: { wallet: wallet._id } },
    { $group: { _id: { d: "$direction", s: { $ifNull: ["$fundingSource", "UNCLASSIFIED"] } }, total: { $sum: "$amount" }, lp: { $sum: { $ifNull: ["$legacySplit.personal", 0] } }, lk: { $sum: { $ifNull: ["$legacySplit.kivexPay", 0] } } } },
  ]);
  const sign = (d: string) => (d === "credit" ? 1 : -1);
  const ledgerNet = rows.reduce((s, r) => s + sign(r._id.d) * r.total, 0);
  const bucketNet = (src: "PERSONAL" | "KIVEXPAY") =>
    rows.reduce((s, r) => s + (r._id.s === src ? sign(r._id.d) * r.total : 0) + sign(r._id.d) * (src === "PERSONAL" ? r.lp : r.lk), 0);
  // Entries with neither a bucket nor a legacy split cannot be attributed: skip the per-bucket comparison for such wallets.
  const unclassified = rows.some((r) => r._id.s === "UNCLASSIFIED" && r.lp + r.lk === 0);
  const personalOk = unclassified || bucketNet("PERSONAL") === (wallet.personalBalance ?? 0);
  const kivexOk = unclassified || bucketNet("KIVEXPAY") === (wallet.kivexPayBalance ?? 0);
  const totalsOk = (wallet.personalBalance ?? 0) + (wallet.kivexPayBalance ?? 0) === wallet.availableBalance;
  return {
    ok: ledgerNet === wallet.ledgerBalance && wallet.ledgerBalance === wallet.availableBalance && totalsOk && personalOk && kivexOk,
    ledgerNet, wallet: wallet.ledgerBalance, bucketsChecked: !unclassified,
    personal: { wallet: wallet.personalBalance ?? 0, ledger: bucketNet("PERSONAL") }, kivexPay: { wallet: wallet.kivexPayBalance ?? 0, ledger: bucketNet("KIVEXPAY") },
  };
}