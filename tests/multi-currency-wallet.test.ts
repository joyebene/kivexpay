import { describe, expect, it } from "vitest";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Transaction } from "@/models/Transaction";
import { Notification } from "@/models/Notification";
import { AdminAuditLog } from "@/models/AdminAuditLog";
import { Withdrawal } from "@/models/Withdrawal";
import { ADMIN_CREDIT_MAX_MINOR, completeWithdrawal, creditByAdmin, executeTransfer, rejectWithdrawal, reverseTransaction, verifyWalletAgainstLedger } from "@/lib/ledger/ledger";
import { sendMoneyAsAdmin, searchUsers } from "@/services/admin-wallet-service";
import { sendMoney } from "@/services/transfer-service";
import { withdraw } from "@/services/withdrawal-service";
import { getUserWallets } from "@/services/wallet-service";
import { can } from "@/lib/auth/rbac";
import { WITHDRAWAL_RESTRICTED_MESSAGE, WITHDRAWAL_RESTRICTED_TITLE } from "@/lib/wallet/messages";
import { formatMoney, toMinorUnits, CURRENCIES, type Currency } from "@/lib/utils/money";
import { fund, makeStaff, makeUser, makeVerified, plainTx, wallet } from "./helpers";

const key = (() => { let n = 0; return (p = "k") => `${p}-${++n}-${Date.now()}-xxxx`; })();

async function ledgerBalancedPerCurrency() {
  const rows = await LedgerEntry.aggregate([{ $group: { _id: { c: "$currency", d: "$direction" }, t: { $sum: "$amount" } } }]);
  for (const c of CURRENCIES) {
    const d = rows.find((r) => r._id.c === c && r._id.d === "debit")?.t ?? 0;
    const cr = rows.find((r) => r._id.c === c && r._id.d === "credit")?.t ?? 0;
    expect(d, `ledger balanced in ${c}`).toBe(cr);
  }
}
async function invariant(userId: import("mongoose").Types.ObjectId, c: Currency = "USD") {
  const w = await wallet(userId, c);
  expect(w.personalBalance + w.kivexPayBalance).toBe(w.availableBalance);
  expect((await verifyWalletAgainstLedger(w._id)).ok).toBe(true);
}
async function adminCredit(actor: Awaited<ReturnType<typeof makeStaff>>, to: { _id: import("mongoose").Types.ObjectId }, amount: string, currency: Currency = "USD", k = key("adm")) {
  return sendMoneyAsAdmin(actor, { recipientUserId: String(to._id), currency, amount, reason: "Goodwill credit for testing", idempotencyKey: k });
}

describe("multi-currency wallets", () => {
  it("a new user has independent USD, GBP and EUR wallets, all starting at zero with separate buckets", async () => {
    const u = await makeUser();
    const wallets = await Wallet.find({ user: u._id });
    expect(wallets.map((w) => w.currency).sort()).toEqual(["EUR", "GBP", "USD"]);
    for (const w of wallets) { expect(w.availableBalance).toBe(0); expect(w.personalBalance).toBe(0); expect(w.kivexPayBalance).toBe(0); }
    expect(new Set(wallets.map((w) => w.walletId)).size).toBe(3);
  });

  it("total equals personal + KivexPay, and currencies never mix", async () => {
    const u = await makeUser(); const admin = await makeStaff("finance");
    await fund(u._id, 100_000, "USD");
    await adminCredit(admin, u, "500.00", "USD");
    await fund(u._id, 5_000, "GBP");
    const [usd, gbp, eur] = await getUserWallets(u._id);
    expect(usd).toMatchObject({ currency: "USD", totalBalance: 150_000, personalBalance: 100_000, kivexPayBalance: 50_000, withdrawableBalance: 100_000 });
    expect(gbp).toMatchObject({ currency: "GBP", totalBalance: 5_000, personalBalance: 5_000, kivexPayBalance: 0 });
    expect(eur).toMatchObject({ currency: "EUR", totalBalance: 0 });
    await ledgerBalancedPerCurrency();
  });

  it("stores integer minor units only and formats with the right symbol", async () => {
    expect(toMinorUnits("10.00")).toBe(1000);
    expect(toMinorUnits("0.1")).toBe(10);
    expect(() => toMinorUnits("1.005")).toThrow();
    expect(() => toMinorUnits("-1")).toThrow();
    expect(formatMoney(150_000, "USD")).toBe("$1,500.00");
    expect(formatMoney(50_000, "GBP")).toBe("£500.00");
    expect(formatMoney(25_000, "EUR")).toBe("€250.00");
    const u = await makeUser();
    await expect(Wallet.create({ walletId: "WAL-BAD", user: u._id, currency: "GBP", personalBalance: 1.5 })).rejects.toThrow();
  });
});

describe("admin funding (WALLET MANAGEMENT -> SEND MONEY)", () => {
  it("finds users by email, username and account id, including brand-new zero-balance users", async () => {
    const u = await makeUser();
    for (const q of [u.email, u.username, u.accountId]) expect((await searchUsers(q)).map((x) => String(x.id))).toContain(String(u._id));
  });

  it("credits a zero-balance user in USD, GBP and EUR: KivexPay funds + total only, personal untouched", async () => {
    const admin = await makeStaff("finance");
    for (const [c, amt] of [["USD", "250.00"], ["GBP", "100.50"], ["EUR", "75"]] as const) {
      const u = await makeUser();
      const { transaction, duplicate } = await adminCredit(admin, u, amt, c);
      expect(duplicate).toBe(false);
      const w = await wallet(u._id, c);
      const minor = toMinorUnits(amt);
      expect(w).toMatchObject({ personalBalance: 0, kivexPayBalance: minor, availableBalance: minor });
      expect(await plainTx(transaction._id)).toMatchObject({ type: "admin_credit", fundingSource: "KIVEXPAY", withdrawalRestricted: true, currency: c, status: "successful" });
      await invariant(u._id, c);
    }
    await ledgerBalancedPerCurrency();
  });

  it("writes an audit record with admin, recipient, amount, currency, reason and transaction id, and notifies the recipient", async () => {
    const admin = await makeStaff("finance"); const u = await makeUser();
    const { transaction } = await adminCredit(admin, u, "500.00", "USD");
    const log = await AdminAuditLog.findOne({ action: "wallet.admin_credit" });
    expect(log).toBeTruthy();
    expect(log!.actor).toEqual(admin._id);
    expect(log!.details).toMatchObject({ recipientUserId: String(u._id), amount: 50_000, currency: "USD", reason: "Goodwill credit for testing", transactionId: String(transaction._id), status: "successful" });
    const n = await Notification.findOne({ user: u._id, title: "Wallet credited" });
    expect(n?.message).toBe("Your KivexPay wallet has been credited with $500.00 by KivexPay Administration.");
    expect(await Transaction.countDocuments({ recipient: u._id, type: "admin_credit" })).toBe(1); // visible in their history
  });

  it("is idempotent: the same request cannot credit twice, and a reused key for a different credit is refused", async () => {
    const admin = await makeStaff("finance"); const u = await makeUser(); const k = key("dup");
    const a = await adminCredit(admin, u, "100.00", "USD", k);
    const b = await adminCredit(admin, u, "100.00", "USD", k);
    expect(b.duplicate).toBe(true);
    expect(String(b.transaction._id)).toBe(String(a.transaction._id));
    expect((await wallet(u._id)).availableBalance).toBe(10_000);
    await expect(adminCredit(admin, u, "999.00", "USD", k)).rejects.toMatchObject({ code: "idempotency_conflict" });
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => adminCredit(admin, u, "10.00", "USD", "concurrent-key-1")));
    expect(results.filter((r) => r.status === "fulfilled" && !r.value.duplicate).length).toBe(1);
    expect((await wallet(u._id)).availableBalance).toBe(10_000 + 1_000);
  });

  it("validates amount, reason and currency", async () => {
    const admin = await makeStaff("finance"); const u = await makeUser();
    await expect(creditByAdmin({ actorId: admin._id, recipientUserId: u._id, currency: "USD", amountCents: 0, reason: "valid reason here", idempotencyKey: key() })).rejects.toThrow();
    await expect(creditByAdmin({ actorId: admin._id, recipientUserId: u._id, currency: "USD", amountCents: ADMIN_CREDIT_MAX_MINOR + 1, reason: "valid reason here", idempotencyKey: key() })).rejects.toMatchObject({ code: "above_max" });
    await expect(creditByAdmin({ actorId: admin._id, recipientUserId: u._id, currency: "USD", amountCents: 100, reason: "short", idempotencyKey: key() })).rejects.toThrow();
    await expect(creditByAdmin({ actorId: admin._id, recipientUserId: u._id, currency: "JPY" as Currency, amountCents: 100, reason: "valid reason here", idempotencyKey: key() })).rejects.toMatchObject({ code: "unsupported_currency" });
    await expect(sendMoneyAsAdmin(admin, { recipientUserId: String(u._id), currency: "USD", amount: "1.999", reason: "valid reason here", idempotencyKey: key() })).rejects.toThrow();
    expect((await wallet(u._id)).availableBalance).toBe(0);
  });

  it("only roles with wallets:fund may send money (support, compliance and admin may not)", () => {
    expect(can("finance", "wallets:fund")).toBe(true);
    expect(can("super_admin", "wallets:fund")).toBe(true);
    for (const r of ["customer", "support", "compliance", "admin"] as const) expect(can(r, "wallets:fund")).toBe(false);
  });

  it("an admin credit can be reversed (never deleted) while the funds are unspent, and not after they are spent", async () => {
    const admin = await makeStaff("finance"); const a = await makeUser(), b = await makeUser();
    const { transaction } = await adminCredit(admin, a, "200.00", "USD");
    const rev = await reverseTransaction(transaction._id, "Credited in error", admin._id);
    expect(rev.type).toBe("reversal");
    expect((await Transaction.findById(transaction._id))!.status).toBe("reversed");
    expect((await wallet(a._id)).availableBalance).toBe(0);
    expect(await LedgerEntry.countDocuments({ transaction: transaction._id })).toBe(2); // original rows still there
    const t2 = await adminCredit(admin, a, "200.00", "USD");
    await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 20_000, idempotencyKey: key() });
    await expect(reverseTransaction(t2.transaction._id, "too late now")).rejects.toMatchObject({ code: "insufficient_funds" });
    expect((await Transaction.findById(t2.transaction._id))!.status).toBe("successful");
    await ledgerBalancedPerCurrency();
  });
});

describe("internal transfers and funding categories", () => {
  it("debits KivexPay funds first, then personal; recipient gets everything as KivexPay funds", async () => {
    const admin = await makeStaff("finance"); const a = await makeUser(), b = await makeUser();
    await fund(a._id, 100_000); await adminCredit(admin, a, "500.00");
    const { transaction } = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 60_000, idempotencyKey: key() });
    expect((await plainTx(transaction._id)).allocation).toMatchObject({ kivexPay: 50_000, personal: 10_000 });
    expect(await wallet(a._id)).toMatchObject({ kivexPayBalance: 0, personalBalance: 90_000, availableBalance: 90_000 });
    expect(await wallet(b._id)).toMatchObject({ kivexPayBalance: 60_000, personalBalance: 0, availableBalance: 60_000 });
    expect(await plainTx(transaction._id)).toMatchObject({ fundingSource: "KIVEXPAY", withdrawalRestricted: true });
    await invariant(a._id); await invariant(b._id); await ledgerBalancedPerCurrency();
  });

  it("allows sending personal-only, KivexPay-only and mixed balances", async () => {
    const admin = await makeStaff("finance"); const p = await makeUser(), k = await makeUser(), m = await makeUser(), dest = await makeUser();
    await fund(p._id, 10_000); await adminCredit(admin, k, "100.00"); await fund(m._id, 5_000); await adminCredit(admin, m, "50.00");
    for (const u of [p, k]) await executeTransfer({ senderUserId: u._id, recipientUserId: dest._id, amountCents: 10_000, idempotencyKey: key() });
    await executeTransfer({ senderUserId: m._id, recipientUserId: dest._id, amountCents: 10_000, idempotencyKey: key() });
    expect((await wallet(dest._id)).kivexPayBalance).toBe(30_000);
    expect((await wallet(dest._id)).personalBalance).toBe(0);
    expect(await wallet(m._id)).toMatchObject({ kivexPayBalance: 0, personalBalance: 0 });
  });

  it("restricted funds stay restricted across repeated transfers and can never be withdrawn", async () => {
    const a = await makeVerified(), b = await makeVerified(), c = await makeVerified(), d = await makeVerified();
    await fund(a._id, 100_000);
    await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 60_000, idempotencyKey: key() });
    await executeTransfer({ senderUserId: b._id, recipientUserId: c._id, amountCents: 40_000, idempotencyKey: key() });
    await executeTransfer({ senderUserId: c._id, recipientUserId: d._id, amountCents: 20_000, idempotencyKey: key() });
    expect(await wallet(a._id)).toMatchObject({ personalBalance: 40_000, kivexPayBalance: 0 });
    for (const u of [b, c, d]) expect(await wallet(u._id)).toMatchObject({ personalBalance: 0, kivexPayBalance: 20_000 });
    for (const u of [b, c, d]) await expect(withdraw(u, { amount: "1.00", currency: "USD", payoutLabel: "Bank", payoutDetails: "GB00 TEST 0000", idempotencyKey: key("w") })).rejects.toMatchObject({ code: "withdrawal_restricted" });
    for (const u of [a, b, c, d]) await invariant(u._id);
    await ledgerBalancedPerCurrency();
  });

  it("rejects insufficient balance, cross-currency transfers and duplicate requests", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 1_000); await fund(a._id, 50_000, "GBP");
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 1_001, idempotencyKey: key() })).rejects.toMatchObject({ code: "insufficient_funds" });
    // USD sender wallet, GBP recipient wallet: refused, nothing moves.
    const gbpOfB = await wallet(b._id, "GBP");
    await expect(executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 500, currency: "USD", recipientWalletId: gbpOfB._id, idempotencyKey: key() })).rejects.toMatchObject({ code: "cross_currency_unsupported" });
    // GBP funds cannot pay a USD amount, and a USD transfer never credits GBP/EUR.
    await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 500, currency: "USD", idempotencyKey: key() });
    expect(await wallet(b._id, "USD")).toMatchObject({ kivexPayBalance: 500 });
    expect((await wallet(b._id, "GBP")).availableBalance).toBe(0);
    expect((await wallet(b._id, "EUR")).availableBalance).toBe(0);
    expect((await wallet(a._id, "GBP")).availableBalance).toBe(50_000);
    const k = key("same");
    const r1 = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 100, idempotencyKey: k });
    const r2 = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 100, idempotencyKey: k });
    expect(r2.duplicate).toBe(true); expect(String(r2.transaction._id)).toBe(String(r1.transaction._id));
  });

  it("transfers in GBP via the service use GBP wallets and the right symbol in notifications", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 100_000, "GBP");
    await sendMoney(a, { recipient: b.username, amount: "100.00", currency: "GBP", idempotencyKey: key("svc") });
    expect(await wallet(b._id, "GBP")).toMatchObject({ kivexPayBalance: 10_000, personalBalance: 0 });
    expect((await wallet(b._id, "USD")).availableBalance).toBe(0);
    const n = await Notification.findOne({ user: b._id, title: "Money received" });
    expect(n?.message).toBe("You have received £100.00 from another KivexPay user.");
  });

  it("concurrent transfers cannot overspend either bucket", async () => {
    const admin = await makeStaff("finance"); const a = await makeUser(), b = await makeUser();
    await fund(a._id, 5_000); await adminCredit(admin, a, "50.00"); // 5000 personal + 5000 kivex
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 3_000, idempotencyKey: key("race") })));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(3);
    const wa = await wallet(a._id), wb = await wallet(b._id);
    expect(wa.personalBalance).toBeGreaterThanOrEqual(0); expect(wa.kivexPayBalance).toBeGreaterThanOrEqual(0);
    expect(wa.availableBalance).toBe(1_000); expect(wb.kivexPayBalance).toBe(9_000);
    await invariant(a._id); await invariant(b._id); await ledgerBalancedPerCurrency();
  });

  it("reversing a mixed-bucket transfer restores each bucket exactly", async () => {
    const admin = await makeStaff("finance"); const a = await makeUser(), b = await makeUser();
    await fund(a._id, 10_000); await adminCredit(admin, a, "30.00");
    const { transaction } = await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 5_000, idempotencyKey: key() });
    await reverseTransaction(transaction._id, "Dispute upheld", admin._id);
    expect(await wallet(a._id)).toMatchObject({ personalBalance: 10_000, kivexPayBalance: 3_000 });
    expect(await wallet(b._id)).toMatchObject({ personalBalance: 0, kivexPayBalance: 0 });
    await invariant(a._id); await ledgerBalancedPerCurrency();
  });
});

describe("withdrawals", () => {
  const req = (amount: string, currency = "USD") => ({ amount, currency, payoutLabel: "Test Bank", payoutDetails: "GB00 TEST 0000 1234", idempotencyKey: key("wd") });

  it("withdraws eligible personal funds while restricted funds stay untouched (Example A)", async () => {
    const admin = await makeStaff("finance"); const u = await makeVerified();
    await fund(u._id, 100_000); await adminCredit(admin, u, "500.00");
    const r = await withdraw(u, req("400.00")); // below the 2FA step-up threshold
    expect(r.withdrawal.status).toBe("pending");
    expect(await wallet(u._id)).toMatchObject({ personalBalance: 60_000, kivexPayBalance: 50_000, availableBalance: 110_000 });
    const entries = await LedgerEntry.find({ transaction: r.transaction._id }).lean();
    expect(entries.find((e) => e.wallet)).toMatchObject({ direction: "debit", fundingSource: "PERSONAL", amount: 40_000 });
    expect(await plainTx(r.transaction._id)).toMatchObject({ type: "withdrawal", currency: "USD" });
    await invariant(u._id); await ledgerBalancedPerCurrency();
  });

  it("rejects more than the personal balance with the exact customer message (Example B) and a notification", async () => {
    const admin = await makeStaff("finance"); const u = await makeVerified();
    await fund(u._id, 100_000); await adminCredit(admin, u, "500.00");
    const err = await withdraw(u, req("1200.00")).catch((e) => e);
    expect(err).toMatchObject({ code: "withdrawal_restricted", status: 422 });
    expect(err.message).toBe(WITHDRAWAL_RESTRICTED_MESSAGE);
    expect(err.extra).toMatchObject({ title: WITHDRAWAL_RESTRICTED_TITLE });
    expect(WITHDRAWAL_RESTRICTED_TITLE).toBe("Withdrawal Restricted");
    expect(WITHDRAWAL_RESTRICTED_MESSAGE).toContain("Please contact KivexPay Administration for assistance.");
    expect(await Notification.countDocuments({ user: u._id, title: "Withdrawal restricted" })).toBe(1);
    expect(await wallet(u._id)).toMatchObject({ personalBalance: 100_000, kivexPayBalance: 50_000 });
  });

  it("zero personal balance means no direct withdrawal, for admin-funded and transfer-received money (Example C)", async () => {
    const admin = await makeStaff("finance"); const a = await makeVerified(), s = await makeVerified(), x = await makeUser();
    await adminCredit(admin, a, "500.00");
    await expect(withdraw(a, req("100.00"))).rejects.toMatchObject({ code: "withdrawal_restricted" });
    await fund(x._id, 20_000); await executeTransfer({ senderUserId: x._id, recipientUserId: s._id, amountCents: 20_000, idempotencyKey: key() });
    await expect(withdraw(s, req("1.00"))).rejects.toMatchObject({ code: "withdrawal_restricted" });
    expect(await Withdrawal.countDocuments()).toBe(0);
    expect((await wallet(a._id)).kivexPayBalance).toBe(50_000);
  });

  it("with no funds at all the generic insufficient-funds error is used, not the restriction message", async () => {
    const u = await makeVerified();
    await expect(withdraw(u, req("10.00"))).rejects.toMatchObject({ code: "insufficient_funds" });
  });

  it("works per currency and does not touch other currencies", async () => {
    const u = await makeVerified();
    await fund(u._id, 20_000, "EUR"); await fund(u._id, 20_000, "USD");
    await withdraw(u, req("50.00", "EUR"));
    expect((await wallet(u._id, "EUR")).personalBalance).toBe(15_000);
    expect((await wallet(u._id, "USD")).personalBalance).toBe(20_000);
    await expect(withdraw(u, req("1.00", "GBP"))).rejects.toMatchObject({ code: "insufficient_funds" });
  });

  it("concurrent withdrawals cannot overspend, and are idempotent per key", async () => {
    const u = await makeVerified();
    await fund(u._id, 10_000);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => withdraw(u, req("30.00"))));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(3);
    expect((await wallet(u._id)).personalBalance).toBe(1_000);
    await ledgerBalancedPerCurrency();
    const body = req("5.00");
    const a = await withdraw(u, body), b = await withdraw(u, body);
    expect(b.duplicate).toBe(true); expect(String(b.withdrawal._id)).toBe(String(a.withdrawal._id));
    expect((await wallet(u._id)).personalBalance).toBe(500);
  });

  it("requires KYC and a verified email", async () => {
    const u = await makeUser(); await fund(u._id, 10_000);
    await expect(withdraw(u, req("10.00"))).rejects.toMatchObject({ code: "kyc_required" });
  });

  it("admin completion finalises the transaction; rejection returns the money to the PERSONAL bucket", async () => {
    const admin = await makeStaff("finance"); const u = await makeVerified();
    await fund(u._id, 30_000);
    const w1 = await withdraw(u, req("100.00")); const w2 = await withdraw(u, req("50.00"));
    await completeWithdrawal(w1.withdrawal._id, admin._id, "Paid");
    expect((await Transaction.findById(w1.transaction._id))!.status).toBe("successful");
    await rejectWithdrawal(w2.withdrawal._id, admin._id, "Bank details invalid");
    expect(await wallet(u._id)).toMatchObject({ personalBalance: 20_000, kivexPayBalance: 0 });
    await expect(completeWithdrawal(w2.withdrawal._id, admin._id)).rejects.toThrow();
    await invariant(u._id); await ledgerBalancedPerCurrency();
    expect(can("finance", "withdrawals:review")).toBe(true); expect(can("support", "withdrawals:review")).toBe(false);
  });
});
