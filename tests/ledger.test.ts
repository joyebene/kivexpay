import { describe, expect, it } from "vitest";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Transaction } from "@/models/Transaction";
import { Payment } from "@/models/Payment";
import { creditFunding, executeTransfer, reverseTransaction, postAdjustment, assertBalanced, verifyWalletAgainstLedger } from "@/lib/ledger/ledger";
import { makeUser, fund } from "./helpers";

async function ledgerBalanced() {
  const rows = await LedgerEntry.aggregate([{ $group: { _id: "$direction", t: { $sum: "$amount" } } }]);
  const d = rows.find((r) => r._id === "debit")?.t ?? 0;
  const c = rows.find((r) => r._id === "credit")?.t ?? 0;
  return { d, c };
}

describe("ledger", () => {
  it("creates a USD wallet at registration", async () => {
    const u = await makeUser();
    const w = await Wallet.findOne({ user: u._id, currency: "USD" });
    expect(w?.currency).toBe("USD");
    expect(w?.availableBalance).toBe(0);
  });

  it("rejects unbalanced entry sets", () => {
    expect(() => assertBalanced([{ direction: "debit", amount: 100 }, { direction: "credit", amount: 99 }])).toThrow();
  });

  it("funding credits once, even when called twice (no duplicate wallet credit)", async () => {
    const u = await makeUser();
    const w = await Wallet.findOne({ user: u._id, currency: "USD" });
    const p = await Payment.create({ reference: "PAY-T1", user: u._id, wallet: w!._id, provider: "test", amount: 10000, fee: 320, status: "pending" });
    const a = await creditFunding(p._id);
    const b = await creditFunding(p._id);
    expect(a.alreadyProcessed).toBe(false);
    expect(b.alreadyProcessed).toBe(true);
    expect((await Wallet.findOne({ user: u._id, currency: "USD" }))!.availableBalance).toBe(10000);
    const { d, c } = await ledgerBalanced();
    expect(d).toBe(c);
  });

  it("transfers atomically and keeps debits == credits", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 50000);
    const { transaction } = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 12345, idempotencyKey: "k-transfer-1" });
    expect(transaction.status).toBe("successful");
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(50000 - 12345);
    expect((await Wallet.findOne({ user: b._id, currency: "USD" }))!.availableBalance).toBe(12345);
    const { d, c } = await ledgerBalanced();
    expect(d).toBe(c);
    expect((await verifyWalletAgainstLedger((await Wallet.findOne({ user: a._id, currency: "USD" }))!._id)).ok).toBe(true);
  });

  it("prevents negative balances and leaves no partial records", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 1000);
    const before = await Transaction.countDocuments();
    const entriesBefore = await LedgerEntry.countDocuments();
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 1001, idempotencyKey: "k-too-much" })).rejects.toMatchObject({ code: "insufficient_funds" });
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(1000);
    expect((await Wallet.findOne({ user: b._id, currency: "USD" }))!.availableBalance).toBe(0);
    expect(await Transaction.countDocuments()).toBe(before);
    expect(await LedgerEntry.countDocuments()).toBe(entriesBefore);
  });

  it("is idempotent: the same key never moves money twice", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 10000);
    const r1 = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 2500, idempotencyKey: "same-key-1" });
    const r2 = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 2500, idempotencyKey: "same-key-1" });
    expect(r2.duplicate).toBe(true);
    expect(String(r2.transaction._id)).toBe(String(r1.transaction._id));
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(7500);
  });

  it("blocks double-spending under concurrent transfers", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 10000);
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 3000, idempotencyKey: `race-${i}-xxxx` })));
    const ok = results.filter((r) => r.status === "fulfilled").length;
    expect(ok).toBe(3); // 3 x $30 fits in $100; the rest must fail
    const wa = await Wallet.findOne({ user: a._id, currency: "USD" }), wb = await Wallet.findOne({ user: b._id, currency: "USD" });
    expect(wa!.availableBalance).toBe(1000);
    expect(wb!.availableBalance).toBe(9000);
    expect(wa!.availableBalance).toBeGreaterThanOrEqual(0);
    const { d, c } = await ledgerBalanced();
    expect(d).toBe(c);
  });

  it("rejects self transfers and non-integer amounts", async () => {
    const a = await makeUser();
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: a._id, amountCents: 100 })).rejects.toThrow();
    const b = await makeUser();
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 10.5 })).rejects.toThrow();
  });

  it("restricted/suspended senders cannot send; suspended recipients cannot receive", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 5000);
    await Wallet.updateOne({ user: a._id, currency: "USD" }, { $set: { status: "restricted" } });
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 100 })).rejects.toMatchObject({ code: "insufficient_funds" });
    await Wallet.updateOne({ user: a._id, currency: "USD" }, { $set: { status: "active" } });
    await Wallet.updateOne({ user: b._id, currency: "USD" }, { $set: { status: "suspended" } });
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 100 })).rejects.toMatchObject({ code: "recipient_unavailable" });
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(5000);
  });

  it("reverses a transfer with mirrored entries and restores balances", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 10000);
    const { transaction } = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 4000, idempotencyKey: "rev-key-1" });
    await reverseTransaction(transaction._id, "Customer dispute upheld");
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(10000);
    expect((await Wallet.findOne({ user: b._id, currency: "USD" }))!.availableBalance).toBe(0);
    expect((await Transaction.findById(transaction._id))!.status).toBe("reversed");
    await expect(reverseTransaction(transaction._id, "again again again")).rejects.toThrow(); // cannot reverse twice
    const { d, c } = await ledgerBalanced();
    expect(d).toBe(c);
  });

  it("refuses to reverse when the recipient already spent the money (no negative balance)", async () => {
    const a = await makeUser(), b = await makeUser(), c = await makeUser();
    await fund(a._id, 10000);
    const t1 = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 4000, idempotencyKey: "spend-1-xxx" });
    await executeTransfer({ senderUserId: b._id, recipientUserId: c._id, amountCents: 4000, idempotencyKey: "spend-2-xxx" });
    await expect(reverseTransaction(t1.transaction._id, "should not work now")).rejects.toMatchObject({ code: "insufficient_funds" });
    expect((await Transaction.findById(t1.transaction._id))!.status).toBe("successful"); // rolled back
  });

  it("adjustments are balanced and require a reason", async () => {
    const a = await makeUser();
    const w = (await Wallet.findOne({ user: a._id, currency: "USD" }))!;
    await expect(postAdjustment({ walletId: w._id, direction: "credit", amountCents: 500, reason: "short" })).rejects.toThrow();
    await postAdjustment({ walletId: w._id, direction: "credit", amountCents: 500, reason: "Goodwill credit for outage" });
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(500);
    await expect(postAdjustment({ walletId: w._id, direction: "debit", amountCents: 501, reason: "Overdraw attempt here" })).rejects.toThrow();
    const { d, c } = await ledgerBalanced();
    expect(d).toBe(c);
  });
});
