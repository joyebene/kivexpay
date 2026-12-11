import { beforeEach, describe, expect, it, vi } from "vitest";
import { Payment } from "@/models/Payment";
import { Transaction } from "@/models/Transaction";
import { WebhookEvent } from "@/models/WebhookEvent";
import { Notification } from "@/models/Notification";
import { LedgerEntry } from "@/models/LedgerEntry";
import { resetEnvCache } from "@/config/env";
import type { PaymentProvider, ProviderEvent } from "@/lib/payments/types";
import { makeUser, plainTx, wallet } from "./helpers";

const fake: PaymentProvider & { paid: boolean; amount: number; currency: string; lastCurrency?: string } = {
  name: "stripe", paid: true, amount: 0, currency: "usd",
  async createCheckout({ reference, currency }) { fake.lastCurrency = currency; return { providerPaymentId: `cs_${reference}`, redirectUrl: `https://pay.example/${reference}` }; },
  async parseWebhook() { throw new Error("unused"); },
  async retrieve() { return { paid: fake.paid, amountCents: fake.amount, currency: fake.currency }; },
};
vi.mock("@/lib/payments", () => ({ getProvider: () => fake, paymentsEnabled: () => true }));

import { confirmAndCredit, createFunding, handleProviderEvent } from "@/services/funding-service";

beforeEach(() => { fake.paid = true; fake.currency = "usd"; delete process.env.FUNDING_CURRENCIES; resetEnvCache(); });

describe("Stripe funding in USD, GBP and EUR credits PERSONAL funds only", () => {
  for (const [cur, symbol] of [["USD", "$"], ["GBP", "£"], ["EUR", "€"]] as const) {
    it(`${cur}: a verified payment credits the ${cur} personal bucket, nothing else`, async () => {
      const u = await makeUser();
      const { payment, redirectUrl } = await createFunding(u, { amount: "100.00", currency: cur, idempotencyKey: `fund-${cur}-0001` });
      expect(redirectUrl).toContain("https://pay.example/");
      expect(fake.lastCurrency).toBe(cur);
      expect(payment.currency).toBe(cur);
      expect((await wallet(u._id, cur)).availableBalance).toBe(0); // not credited by merely creating the checkout
      fake.amount = payment.amount + payment.fee; fake.currency = cur.toLowerCase();
      expect((await confirmAndCredit(payment)).credited).toBe(true);
      expect(await wallet(u._id, cur)).toMatchObject({ personalBalance: 10_000, kivexPayBalance: 0, availableBalance: 10_000 });
      for (const other of ["USD", "GBP", "EUR"].filter((c) => c !== cur)) expect((await wallet(u._id, other as "USD")).availableBalance).toBe(0);
      const tx = await plainTx(payment.transaction ?? (await Payment.findById(payment._id))!.transaction);
      expect(tx).toMatchObject({ type: "funding", fundingSource: "PERSONAL", withdrawalRestricted: false, currency: cur });
      const n = await Notification.findOne({ user: u._id, title: "Wallet funded" });
      expect(n?.message).toContain(`${symbol}100.00`);
      const entry = await LedgerEntry.findOne({ transaction: tx._id, wallet: { $exists: true } }).lean();
      expect(entry).toMatchObject({ fundingSource: "PERSONAL", currency: cur });
    });
  }

  it("rejects a currency mismatch from the provider and never credits", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "50.00", currency: "GBP", idempotencyKey: "fund-mismatch-1" });
    fake.amount = payment.amount + payment.fee; fake.currency = "usd"; // customer somehow paid in USD
    await expect(confirmAndCredit(payment)).rejects.toMatchObject({ code: "amount_mismatch" });
    expect((await wallet(u._id, "GBP")).availableBalance).toBe(0);
    expect((await wallet(u._id, "USD")).availableBalance).toBe(0);
    expect((await Payment.findById(payment._id))!.reconciliationStatus).toBe("mismatch");
  });

  it("rejects an incorrect amount", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "50.00", currency: "EUR", idempotencyKey: "fund-amount-01" });
    fake.amount = 1; fake.currency = "eur";
    await expect(confirmAndCredit(payment)).rejects.toMatchObject({ code: "amount_mismatch" });
    expect((await wallet(u._id, "EUR")).availableBalance).toBe(0);
  });

  it("failed and cancelled payments, and unpaid sessions, never credit", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "50.00", currency: "GBP", idempotencyKey: "fund-fail-0001" });
    fake.paid = false;
    expect((await confirmAndCredit(payment)).credited).toBe(false);
    await handleProviderEvent({ kind: "payment_failed", eventId: "evt_f1", providerPaymentId: payment.providerPaymentId!, reason: "declined" }, {});
    expect((await Payment.findById(payment._id))!.status).toBe("failed");
    const { payment: p2 } = await createFunding(u, { amount: "50.00", currency: "GBP", idempotencyKey: "fund-cancel-001" });
    await handleProviderEvent({ kind: "payment_cancelled", eventId: "evt_c1", providerPaymentId: p2.providerPaymentId! }, {});
    expect((await wallet(u._id, "GBP")).availableBalance).toBe(0);
    expect(await Transaction.countDocuments({ type: "funding" })).toBe(0);
  });

  it("duplicate webhooks credit exactly once", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "40.00", currency: "EUR", idempotencyKey: "fund-dupwh-001" });
    fake.amount = payment.amount + payment.fee; fake.currency = "eur";
    const ev: ProviderEvent = { kind: "payment_succeeded", eventId: "evt_dup", providerPaymentId: payment.providerPaymentId!, amountCents: fake.amount, currency: "eur" };
    expect((await handleProviderEvent(ev, {})).status).toBe("processed");
    expect((await handleProviderEvent(ev, {})).status).toBe("duplicate");
    expect((await wallet(u._id, "EUR")).personalBalance).toBe(4_000);
    expect(await WebhookEvent.countDocuments()).toBe(1);
    expect(await Transaction.countDocuments({ type: "funding" })).toBe(1);
  });

  it("a refund reverses the PERSONAL credit in the same currency", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "40.00", currency: "GBP", idempotencyKey: "fund-refund-01" });
    fake.amount = payment.amount + payment.fee; fake.currency = "gbp";
    await confirmAndCredit(payment);
    await handleProviderEvent({ kind: "payment_refunded", eventId: "evt_r", providerPaymentId: payment.providerPaymentId!, amountCents: 4_000 }, {});
    expect(await wallet(u._id, "GBP")).toMatchObject({ personalBalance: 0, availableBalance: 0 });
  });

  it("does not offer a currency that is not enabled, or an unknown one", async () => {
    const u = await makeUser();
    process.env.FUNDING_CURRENCIES = "USD"; resetEnvCache();
    await expect(createFunding(u, { amount: "50.00", currency: "GBP", idempotencyKey: "fund-off-00001" })).rejects.toMatchObject({ code: "currency_unavailable" });
    await expect(createFunding(u, { amount: "50.00", currency: "JPY", idempotencyKey: "fund-off-00002" })).rejects.toMatchObject({ code: "currency_unavailable" });
    expect(await Payment.countDocuments()).toBe(0);
  });
});
