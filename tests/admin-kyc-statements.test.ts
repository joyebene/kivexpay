import { describe, expect, it } from "vitest";
import { can, isStaff, type Permission } from "@/lib/auth/rbac";
import { ROLES, User } from "@/models/User";
import { KYCApplication } from "@/models/KYCApplication";
import { AdminAuditLog } from "@/models/AdminAuditLog";
import { Notification } from "@/models/Notification";
import { EmailLog } from "@/models/EmailLog";
import { Wallet } from "@/models/Wallet";
import { submitKyc, reviewKyc } from "@/services/kyc-service";
import { validateUpload } from "@/lib/storage";
import { buildStatement, generateStatementPdf } from "@/services/statement-service";
import { receiptPdf } from "@/lib/pdf";
import { executeTransfer, postAdjustment, verifyWalletAgainstLedger } from "@/lib/ledger/ledger";
import { rateLimit, resetRateLimits } from "@/lib/security/rate-limit";
import { templates } from "@/lib/email/templates";
import { decrypt } from "@/lib/security/crypto";
import { makeUser, fund } from "./helpers";
import { rm } from "node:fs/promises";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const kycData = { fullLegalName: "Test User", dateOfBirth: "1990-01-01", nationality: "US", country: "United States", address: "1 Test St", phone: "+15550000000", documentType: "passport" as const, documentNumber: "P123456789", taxIdType: "ssn" as const, taxId: "123-45-6789" };

describe("role-based access control", () => {
  it("customers have no admin permissions; roles are scoped", () => {
    const all: Permission[] = ["admin:access", "users:read", "users:manage", "wallets:manage", "transactions:reverse", "adjustments:create", "kyc:review", "payments:read", "support:manage", "announcements:send", "audit:read", "settings:manage"];
    for (const p of all) expect(can("customer", p)).toBe(false);
    expect(isStaff("customer")).toBe(false);
    expect(can("support", "support:manage")).toBe(true);
    expect(can("support", "adjustments:create")).toBe(false);
    expect(can("support", "kyc:review")).toBe(false);
    expect(can("compliance", "kyc:review")).toBe(true);
    expect(can("compliance", "transactions:reverse")).toBe(false);
    expect(can("finance", "adjustments:create")).toBe(true);
    expect(can("finance", "users:manage")).toBe(false);
    expect(can("admin", "settings:manage")).toBe(false);
    expect(can("admin", "adjustments:create")).toBe(false);
    expect(can("super_admin", "settings:manage")).toBe(true);
    for (const r of ROLES.filter((x) => x !== "customer")) expect(can(r, "admin:access")).toBe(true);
  });
});

describe("KYC", () => {
  it("validates uploads by signature, encrypts identity numbers, and blocks duplicates while in review", async () => {
    expect(() => validateUpload(Buffer.from("MZ not an image"), "image/png")).toThrow();
    expect(() => validateUpload(PNG, "application/x-msdownload")).toThrow();
    expect(validateUpload(PNG, "image/png")).toBe("png");
    const u = await makeUser();
    const app = await submitKyc(u._id, kycData, [{ kind: "id_front", buffer: PNG, mime: "image/png" }]);
    const raw = JSON.stringify(await KYCApplication.collection.findOne({ _id: app._id }));
    expect(raw).not.toContain("P123456789");
    expect(raw).not.toContain("123-45-6789");
    expect(raw).not.toContain("123456789");
    const full = await KYCApplication.findById(app._id).select("+documentNumberEnc +taxIdEnc");
    expect(decrypt(full!.documentNumberEnc)).toBe("P123456789");
    expect(decrypt(full!.taxIdEnc!)).toBe("123-45-6789");
    expect(app.documentNumberLast4).toBe("6789");
    expect((await User.findById(u._id))!.kycStatus).toBe("pending");
    await expect(submitKyc(u._id, kycData, [{ kind: "id_front", buffer: PNG, mime: "image/png" }])).rejects.toMatchObject({ code: "in_review" });
    await expect(submitKyc((await makeUser())._id, kycData, [])).rejects.toThrow(); // front of ID required
    await rm("./storage-test", { recursive: true, force: true });
  });

  it("admin review: approve/reject/request-info update status, notify, email and write audit logs", async () => {
    const u = await makeUser(), admin = await makeUser();
    await User.updateOne({ _id: admin._id }, { $set: { role: "compliance" } });
    const actor = { _id: admin._id, role: "compliance" as const };
    const app = await submitKyc(u._id, kycData, [{ kind: "id_front", buffer: PNG, mime: "image/png" }]);
    await reviewKyc(actor, app.id, { action: "start_review" });
    expect((await User.findById(u._id))!.kycStatus).toBe("under_review");
    await expect(reviewKyc(actor, app.id, { action: "reject" })).rejects.toThrow(); // reason required
    await reviewKyc(actor, app.id, { action: "request_info", reason: "Please upload a clearer photo" });
    expect((await User.findById(u._id))!.kycStatus).toBe("requires_info");
    await reviewKyc(actor, app.id, { action: "reject", reason: "Document expired" });
    expect(await EmailLog.countDocuments({ to: u.email, template: "kycRejected" })).toBe(1);
    await reviewKyc(actor, app.id, { action: "approve" });
    expect((await User.findById(u._id))!.kycStatus).toBe("verified");
    expect(await Notification.countDocuments({ user: u._id, category: "kyc" })).toBeGreaterThanOrEqual(4);
    expect(await AdminAuditLog.countDocuments({ action: /^kyc\./ })).toBeGreaterThanOrEqual(4);
    await rm("./storage-test", { recursive: true, force: true });
  });
});

describe("statements and receipts come from ledger data", () => {
  it("computes opening/closing/received/sent and the PDF is valid", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 30_000);
    await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 5_000, idempotencyKey: "stmt-key-001" });
    await fund(b._id, 1_000);
    const from = new Date(Date.now() - 86400_000), to = new Date();
    const sa = await buildStatement(a._id, from, to);
    expect(sa).toMatchObject({ opening: 0, received: 30_000, sent: 5_000, closing: 25_000 });
    expect(sa.rows).toHaveLength(2);
    expect(sa.rows.at(-1)!.balance).toBe(25_000);
    const sb = await buildStatement(b._id, from, to);
    expect(sb).toMatchObject({ received: 6_000, closing: 6_000 });
    // a window entirely after all activity: opening balance carries forward
    const later = await buildStatement(a._id, new Date(Date.now() + 86400_000), new Date(Date.now() + 2 * 86400_000));
    expect(later.opening).toBe(25_000);
    expect(later.closing).toBe(25_000);
    const pdf = await generateStatementPdf(a._id, from, to);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(buildStatement(a._id, to, from)).rejects.toThrow();
    const r = await receiptPdf({ customerName: "T U", reference: "TRF-1", type: "Money sent", status: "successful", amount: 5000, fee: 0, direction: "debit", counterparty: "B U.", date: new Date() });
    expect(r.subarray(0, 5).toString()).toBe("%PDF-");
  });
});

describe("controlled adjustments", () => {
  it("adjustments keep the ledger reconciled with the wallet", async () => {
    const u = await makeUser();
    const w = (await Wallet.findOne({ user: u._id, currency: "USD" }))!;
    await postAdjustment({ walletId: w._id, direction: "credit", amountCents: 2500, reason: "Goodwill credit after outage" });
    await postAdjustment({ walletId: w._id, direction: "debit", amountCents: 1000, reason: "Correction of duplicate credit" });
    const check = await verifyWalletAgainstLedger(w._id);
    expect(check.ok).toBe(true);
    expect(check.ledgerNet).toBe(1500);
  });
});

describe("security utilities", () => {
  it("rate limiter blocks after the limit and reports retry-after", () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 60_000).ok).toBe(true);
    const blocked = rateLimit("k", 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
    expect(rateLimit("other", 3, 60_000).ok).toBe(true);
  });
  it("email templates are branded, escape HTML and never include secrets", () => {
    const t = templates.moneyReceived({ name: "<script>alert(1)</script>", reference: "TRF-1", sender: "A B.", amount: 12345 });
    expect(t.html).toContain("KivexPay");
    expect(t.html).toContain("$123.45");
    expect(t.html).not.toContain("<script>alert");
    expect(t.html).toContain("support@kivexpay.test");
    expect(t.subject).toBe("You received money");
    expect(templates.passwordChanged({ name: "A" }).html.toLowerCase()).not.toContain("password:");
  });
});
