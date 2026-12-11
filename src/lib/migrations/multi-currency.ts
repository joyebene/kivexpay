import type { Types } from "mongoose";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Transaction } from "@/models/Transaction";
import { Payment } from "@/models/Payment";
import { User } from "@/models/User";
import { ensureAllWallets } from "@/lib/ledger/ledger";

/**
 * Migration: single USD balance -> per-currency wallets with PERSONAL / KIVEXPAY buckets.
 *
 * Rules (never guess; uncertain money is RESTRICTED, never withdrawable):
 *  - credit from a verified Stripe funding                    -> PERSONAL
 *  - credit from a funding whose payment is not a verified Stripe payment -> KIVEXPAY, flagged "unverified_funding"
 *  - credit from a transfer or an adjustment                  -> KIVEXPAY (internal-transfer / admin policy)
 *  - debit of a transfer / adjustment                         -> KivexPay first, then personal (the policy used by the new code)
 *  - reversal entries                                         -> mirror the original's buckets where known, else flagged "reversal_inferred"
 *  - if the replay does not reproduce the wallet's balance    -> the whole balance becomes KIVEXPAY and the wallet is flagged "balance_mismatch"
 *
 * Idempotent: wallets that already hold bucket fields are skipped (a crashed run is simply replayed: tagged rows are trusted). Ledger amounts are never
 * edited; only the new classification metadata (fundingSource / legacySplit / currency) is added to rows that lack it.
 */
export type MigrationReport = {
  dryRun: boolean;
  walletsExamined: number; walletsMigrated: number; walletsSkipped: number; walletsCreated: number;
  entriesTagged: number; transactionsTagged: number;
  totals: Record<string, { personal: number; kivexPay: number; unclassifiedRestricted: number }>;
  flagged: { walletId: string; user: string; currency: string; balance: number; personal: number; kivexPay: number; reasons: string[] }[];
};

type Bucket = { personal: number; kivex: number };

export async function migrateMultiCurrency(opts: { dryRun?: boolean } = {}): Promise<MigrationReport> {
  const dryRun = opts.dryRun ?? true;
  const report: MigrationReport = { dryRun, walletsExamined: 0, walletsMigrated: 0, walletsSkipped: 0, walletsCreated: 0, entriesTagged: 0, transactionsTagged: 0, totals: {}, flagged: [] };

  if (!dryRun) {
    // Old schema had UNIQUE(user): drop it in favour of UNIQUE(user, currency).
    await Wallet.syncIndexes();
  }

  const wallets = await Wallet.find({}).lean();
  for (const w of wallets) {
    report.walletsExamined++;
    const entries = await LedgerEntry.find({ wallet: w._id }).sort({ createdAt: 1, _id: 1 }).lean();
    const needs = w.personalBalance === undefined || w.kivexPayBalance === undefined; // once bucket fields exist, live code owns them: never recompute
    if (!needs) { report.walletsSkipped++; continue; }

    const reasons = new Set<string>();
    const txIds = [...new Set(entries.map((e) => String(e.transaction)))];
    const txs = await Transaction.find({ _id: { $in: txIds } }).lean();
    const txById = new Map(txs.map((t) => [String(t._id), t]));
    const payIds = txs.map((t) => t.payment).filter(Boolean);
    const pays = await Payment.find({ _id: { $in: payIds } }).select("provider status").lean();
    const payById = new Map(pays.map((p) => [String(p._id), p]));

    const state: Bucket = { personal: 0, kivex: 0 };
    const debitSplits = new Map<string, Bucket>(); // tx -> how THIS wallet's debit was split (for mirrored reversals)
    const creditBuckets = new Map<string, "PERSONAL" | "KIVEXPAY">();
    const updates: { id: Types.ObjectId; set: Record<string, unknown> }[] = [];

    const takeKivexFirst = (amt: number): Bucket => {
      const k = Math.min(state.kivex, amt);
      const p = amt - k;
      if (p > state.personal) { reasons.add("debit_exceeds_replayed_balance"); }
      state.kivex -= k; state.personal -= Math.min(p, state.personal);
      return { personal: p, kivex: k };
    };

    for (const e of entries) {
      const tx = txById.get(String(e.transaction));
      const set: Record<string, unknown> = {};
      if (!e.currency) set.currency = w.currency;
      let src: "PERSONAL" | "KIVEXPAY" | null = null;
      let split: Bucket | null = null;

      if (e.fundingSource) { // already classified (post-migration activity or earlier partial run): trust it
        src = e.fundingSource as "PERSONAL" | "KIVEXPAY";
        if (e.direction === "credit") state[src === "PERSONAL" ? "personal" : "kivex"] += e.amount; else state[src === "PERSONAL" ? "personal" : "kivex"] -= e.amount;
      } else if (e.legacySplit) {
        const lp = e.legacySplit.personal ?? 0, lk = e.legacySplit.kivexPay ?? 0;
        const sgn = e.direction === "credit" ? 1 : -1;
        state.personal += sgn * lp; state.kivex += sgn * lk;
      } else if (e.direction === "credit") {
        if (e.isReversal && tx?.reverses) {
          const prior = debitSplits.get(String(tx.reverses));
          if (prior) { state.personal += prior.personal; state.kivex += prior.kivex; split = prior; }
          else { state.kivex += e.amount; src = "KIVEXPAY"; reasons.add("reversal_inferred"); }
        } else if (tx?.type === "funding") {
          const pay = tx.payment ? payById.get(String(tx.payment)) : undefined;
          if (pay?.provider === "stripe" && pay.status !== "failed" && pay.status !== "cancelled") { state.personal += e.amount; src = "PERSONAL"; }
          else { state.kivex += e.amount; src = "KIVEXPAY"; reasons.add("unverified_funding"); }
        } else if (tx?.type === "transfer" || tx?.type === "adjustment") { state.kivex += e.amount; src = "KIVEXPAY"; }
        else { state.kivex += e.amount; src = "KIVEXPAY"; reasons.add("unknown_credit_source"); }
        if (src) creditBuckets.set(String(e.transaction), src);
      } else { // debit
        if (e.isReversal && tx?.reverses) {
          const origCredit = creditBuckets.get(String(tx.reverses));
          const origTx = txById.get(String(tx.reverses)) ?? null;
          const b: "PERSONAL" | "KIVEXPAY" = origCredit ?? (origTx?.type === "funding" ? "PERSONAL" : "KIVEXPAY");
          if (!origCredit) reasons.add("reversal_inferred");
          const f = b === "PERSONAL" ? "personal" : "kivex";
          if (state[f] < e.amount) { reasons.add("reversal_exceeds_bucket"); split = takeKivexFirst(e.amount); }
          else { state[f] -= e.amount; src = b; }
        } else {
          split = takeKivexFirst(e.amount);
          debitSplits.set(String(e.transaction), split);
        }
      }
      if (src) set.fundingSource = src;
      else if (split) {
        if (split.personal === 0 || split.kivex === 0) set.fundingSource = split.kivex === 0 ? "PERSONAL" : "KIVEXPAY";
        else set.legacySplit = { personal: split.personal, kivexPay: split.kivex };
      }
      if (Object.keys(set).length) updates.push({ id: e._id, set });
    }

    let personal = state.personal, kivex = state.kivex;
    if (personal < 0 || kivex < 0 || personal + kivex !== w.availableBalance) {
      reasons.add("balance_mismatch");
      personal = 0; kivex = w.availableBalance; // safe fallback: everything restricted
      for (const u of updates) { delete u.set.fundingSource; delete u.set.legacySplit; } // do not tag entries with an unreliable attribution
    }
    const unclassified = reasons.has("unverified_funding") || reasons.has("balance_mismatch") || reasons.has("reversal_inferred") || reasons.has("unknown_credit_source") || reasons.has("reversal_exceeds_bucket");
    const tot = (report.totals[w.currency] ??= { personal: 0, kivexPay: 0, unclassifiedRestricted: 0 });
    tot.personal += personal; tot.kivexPay += kivex; if (unclassified) tot.unclassifiedRestricted += kivex;
    if (reasons.size) report.flagged.push({ walletId: w.walletId, user: String(w.user), currency: w.currency, balance: w.availableBalance, personal, kivexPay: kivex, reasons: [...reasons] });

    if (!dryRun) {
      const real = updates.filter((u) => Object.keys(u.set).length);
      if (real.length) {
        await LedgerEntry.bulkWrite(real.map((u) => ({ updateOne: { filter: { _id: u.id }, update: { $set: u.set } } })));
        report.entriesTagged += real.length;
      }
      // Optimistic: only applies if the balance did not move while we were replaying.
      const r = await Wallet.updateOne({ _id: w._id, availableBalance: w.availableBalance }, { $set: { personalBalance: personal, kivexPayBalance: kivex } });
      if (r.modifiedCount === 0 && r.matchedCount === 0) { report.flagged.push({ walletId: w.walletId, user: String(w.user), currency: w.currency, balance: w.availableBalance, personal, kivexPay: kivex, reasons: ["balance_changed_during_migration_rerun_required"] }); continue; }
    }
    report.walletsMigrated++;
  }

  // Transaction-level classification metadata (additive).
  const tagTx = async (filter: Record<string, unknown>, set: Record<string, unknown>) => {
    if (dryRun) { report.transactionsTagged += await Transaction.countDocuments({ ...filter, fundingSource: { $exists: false } }); return; }
    const r = await Transaction.updateMany({ ...filter, fundingSource: { $exists: false } }, { $set: set });
    report.transactionsTagged += r.modifiedCount;
  };
  await tagTx({ type: "transfer" }, { fundingSource: "KIVEXPAY", withdrawalRestricted: true });
  await tagTx({ type: "funding" }, { fundingSource: "PERSONAL", withdrawalRestricted: false });

  if (!dryRun) {
    const users = await User.find({}).select("_id").lean();
    for (const u of users) {
      const before = await Wallet.countDocuments({ user: u._id });
      await ensureAllWallets(u._id);
      report.walletsCreated += (await Wallet.countDocuments({ user: u._id })) - before;
    }
  }
  return report;
}
