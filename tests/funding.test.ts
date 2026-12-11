import { describe, expect, it, vi, beforeEach } from "vitest";
import Stripe from "stripe";
import { Payment } from "@/models/Payment";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { WebhookEvent } from "@/models/WebhookEvent";
import { Notification } from "@/models/Notification";
import { EmailLog } from "@/models/EmailLog";
import { LedgerEntry } from "@/models/LedgerEntry";
import { resetEnvCache } from "@/config/env";
import { makeUser } from "./helpers";
import type { PaymentProvider, ProviderEvent } from "@/lib/payments/types";

// A controllable fake provider stands in for Stripe in the business-logic tests.
const fake: PaymentProvider & { paid: boolean; amount: number } = {
  name: "fake", paid: true, amount: 0,
  async createCheckout({ reference }) { return { providerPaymentId: `cs_${reference}`, redirectUrl: `https://pay.example/${reference}` }; },
  async parseWebhook() { throw new Error("unused"); },
  async retrieve() { return { paid: fake.paid, amountCents: fake.amount, currency: "usd" }; },
};
vi.mock("@/lib/payments", () => ({ getProvider: () => fake, paymentsEnabled: () => true }));

import { confirmAndCredit, createFunding, handleProviderEvent } from "@/services/funding-service";

beforeEach(() => { fake.paid = true; });

describe("wallet funding", () => {
  it("creates a pending payment and does NOT credit until verified", async () => {
    const u = await makeUser();
    const r = await createFunding(u, { amount: "100.00", idempotencyKey: "fund-key-0001" });
    expect(r.redirectUrl).toContain("https://pay.example/");
    expect(r.payment.status).toBe("pending");
    expect(r.payment.fee).toBe(320); // 2.9% of $100 + $0.30 default
    expect((await Wallet.findOne({ user: u._id, currency: "USD" }))!.availableBalance).toBe(0);
    expect(await EmailLog.countDocuments({ to: u.email, template: "fundingInitiated" })).toBe(1);
  });

  it("is idempotent on create", async () => {
    const u = await makeUser();
    await createFunding(u, { amount: "50", idempotencyKey: "fund-key-0002" });
    const again = await createFunding(u, { amount: "50", idempotencyKey: "fund-key-0002" });
    expect(again.duplicate).toBe(true);
    expect(await Payment.countDocuments({ user: u._id })).toBe(1);
  });

  it("blocks unverified emails, suspended accounts and out-of-range amounts", async () => {
    const unverified = await makeUser({ verified: false });
    await expect(createFunding(unverified, { amount: "50", idempotencyKey: "fund-key-0003" })).rejects.toMatchObject({ code: "email_unverified" });
    const u = await makeUser();
    await expect(createFunding(u, { amount: "1", idempotencyKey: "fund-key-0004" })).rejects.toThrow();
    await expect(createFunding(u, { amount: "20000", idempotencyKey: "fund-key-0005" })).rejects.toThrow();
    await Wallet.updateOne({ user: u._id, currency: "USD" }, { $set: { status: "suspended" } });
    await expect(createFunding(u, { amount: "50", idempotencyKey: "fund-key-0006" })).rejects.toMatchObject({ code: "wallet_unavailable" });
  });

  it("credits exactly once after provider verification, with notifications, even if confirmed concurrently", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "100.00", idempotencyKey: "fund-key-0007" });
    fake.amount = payment.amount + payment.fee;
    const results = await Promise.allSettled([confirmAndCredit(payment), confirmAndCredit(payment), confirmAndCredit(payment)]);
    expect(results.filter((r) => r.status === "fulfilled" && r.value.credited).length).toBeLessThanOrEqual(1);
    expect((await Wallet.findOne({ user: u._id, currency: "USD" }))!.availableBalance).toBe(10000);
    expect(await Transaction.countDocuments({ type: "funding" })).toBe(1);
    const p = (await Payment.findById(payment._id))!;
    expect(p.status).toBe("successful");
    expect(p.reconciliationStatus).toBe("reconciled");
    expect(await Notification.countDocuments({ user: u._id, title: "Wallet funded" })).toBe(1);
    expect(await EmailLog.countDocuments({ to: u.email, template: "fundingSuccess" })).toBe(1);
    const rows = await LedgerEntry.aggregate([{ $group: { _id: "$direction", t: { $sum: "$amount" } } }]);
    expect(rows.find((r) => r._id === "debit")!.t).toBe(rows.find((r) => r._id === "credit")!.t);
  });

  it("never credits when the provider says unpaid, or when the amount does not match", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "100.00", idempotencyKey: "fund-key-0008" });
    fake.paid = false;
    expect((await confirmAndCredit(payment)).credited).toBe(false);
    fake.paid = true; fake.amount = 1; // tampered / wrong amount
    await expect(confirmAndCredit(payment)).rejects.toMatchObject({ code: "amount_mismatch" });
    expect((await Wallet.findOne({ user: u._id, currency: "USD" }))!.availableBalance).toBe(0);
    expect((await Payment.findById(payment._id))!.reconciliationStatus).toBe("mismatch");
  });

  it("webhook events are de-duplicated (replay safe) and failed events notify the customer", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "40", idempotencyKey: "fund-key-0009" });
    fake.amount = payment.amount + payment.fee;
    const ev: ProviderEvent = { kind: "payment_succeeded", eventId: "evt_1", providerPaymentId: payment.providerPaymentId!, amountCents: fake.amount, currency: "usd" };
    expect((await handleProviderEvent(ev, {})).status).toBe("processed");
    expect((await handleProviderEvent(ev, {})).status).toBe("duplicate");
    expect((await Wallet.findOne({ user: u._id, currency: "USD" }))!.availableBalance).toBe(4000);
    expect(await WebhookEvent.countDocuments()).toBe(1);

    const u2 = await makeUser();
    const { payment: p2 } = await createFunding(u2, { amount: "40", idempotencyKey: "fund-key-0010" });
    await handleProviderEvent({ kind: "payment_failed", eventId: "evt_2", providerPaymentId: p2.providerPaymentId!, reason: "Card declined" }, {});
    expect((await Payment.findById(p2._id))!.status).toBe("failed");
    expect(await EmailLog.countDocuments({ to: u2.email, template: "fundingFailed" })).toBe(1);
    expect((await Wallet.findOne({ user: u2._id, currency: "USD" }))!.availableBalance).toBe(0);
  });

  it("a refund event reverses the credit when funds are still available", async () => {
    const u = await makeUser();
    const { payment } = await createFunding(u, { amount: "40", idempotencyKey: "fund-key-0011" });
    fake.amount = payment.amount + payment.fee;
    await confirmAndCredit(payment);
    await handleProviderEvent({ kind: "payment_refunded", eventId: "evt_3", providerPaymentId: payment.providerPaymentId!, amountCents: 4000 }, {});
    expect((await Wallet.findOne({ user: u._id, currency: "USD" }))!.availableBalance).toBe(0);
    expect((await Payment.findById(payment._id))!.status).toBe("refunded");
  });
});

describe("Stripe webhook signature verification (real implementation)", () => {
  const secret = "whsec_test_secret";
  async function provider() {
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy"; process.env.STRIPE_WEBHOOK_SECRET = secret; process.env.PAYMENT_PROVIDER = "stripe";
    resetEnvCache();
    return (await vi.importActual<typeof import("@/lib/payments/stripe")>("@/lib/payments/stripe")).stripeProvider;
  }
  const payload = JSON.stringify({ id: "evt_abc", object: "event", type: "checkout.session.completed", data: { object: { id: "cs_123", object: "checkout.session", payment_status: "paid", amount_total: 10320, currency: "usd" } } });

  it("accepts a correctly signed payload", async () => {
    const p = await provider();
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    const ev = await p.parseWebhook(payload, header);
    expect(ev).toMatchObject({ kind: "payment_succeeded", providerPaymentId: "cs_123", amountCents: 10320 });
  });
  it("rejects a bad signature, tampered body, and missing header", async () => {
    const p = await provider();
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    await expect(p.parseWebhook(payload, header.replace(/v1=\w+/, "v1=deadbeef"))).rejects.toThrow();
    await expect(p.parseWebhook(payload.replace("10320", "99999999"), header)).rejects.toThrow();
    await expect(p.parseWebhook(payload, null)).rejects.toThrow();
    const wrong = Stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_other" });
    await expect(p.parseWebhook(payload, wrong)).rejects.toThrow();
  });
});
