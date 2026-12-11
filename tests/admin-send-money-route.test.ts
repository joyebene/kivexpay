import { describe, expect, it, vi } from "vitest";
import { forbidden } from "@/lib/utils/errors";
import { can, isStaff, type Permission } from "@/lib/auth/rbac";
import type { User } from "@/models/User";

const state: { current: InstanceType<typeof User> | null } = { current: null };
vi.mock("@/lib/db/connect", () => ({ connectDB: async () => undefined, configureMongoose: () => undefined }));
vi.mock("@/lib/auth/session", () => ({
  requireStaff: async (perm: Permission) => {
    const u = state.current!;
    if (!isStaff(u.role) || !can(u.role, perm)) throw forbidden();
    if (!u.twoFactorEnabled) throw forbidden("Two-factor authentication must be enabled for staff accounts", "staff_2fa_required");
    return { user: u };
  },
  requireFinancialAccess: async () => ({ user: state.current! }),
  clientInfo: async () => ({ ip: "127.0.0.1", userAgent: "vitest" }),
}));
vi.mock("@/services/admin-guard", async (orig) => ({ ...(await orig<typeof import("@/services/admin-guard")>()), requireSensitiveConfirmation: async () => undefined }));

import { POST } from "@/app/api/admin/wallet-management/send-money/route";
import { makeStaff, makeUser, wallet } from "./helpers";

const call = (body: unknown) => POST(new Request("http://localhost:3000/api/admin/wallet-management/send-money", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({}) });

describe("POST /api/admin/wallet-management/send-money authorization", () => {
  it("customers and unauthorised staff roles are refused, and nothing is credited", async () => {
    const target = await makeUser();
    const payload = { recipientUserId: String(target._id), currency: "USD", amount: "10.00", reason: "Attempted unauthorised credit", idempotencyKey: "route-unauth-0001", verificationCode: "123456", confirm: true };
    for (const role of ["support", "compliance", "admin"] as const) {
      state.current = await makeStaff(role);
      expect((await call(payload)).status).toBe(403);
    }
    state.current = await makeUser(); // plain customer
    expect((await call(payload)).status).toBe(403);
    expect((await wallet(target._id)).availableBalance).toBe(0);
  });

  it("finance staff with 2FA can send; without 2FA they cannot; client-supplied balance fields are ignored", async () => {
    const target = await makeUser();
    const payload = { recipientUserId: String(target._id), currency: "GBP", amount: "25.00", reason: "Authorised goodwill credit", idempotencyKey: "route-auth-00001", verificationCode: "123456", confirm: true, personalBalance: 999999, fundingSource: "PERSONAL" };
    state.current = await makeStaff("finance");
    const res = await call(payload);
    expect(res.status).toBe(200);
    expect(await wallet(target._id, "GBP")).toMatchObject({ kivexPayBalance: 2_500, personalBalance: 0 });
    const { User: U } = await import("@/models/User");
    await U.updateOne({ _id: state.current._id }, { $set: { twoFactorEnabled: false } });
    state.current = (await U.findById(state.current._id))!;
    expect((await call({ ...payload, idempotencyKey: "route-auth-00002" })).status).toBe(403);
    expect((await wallet(target._id, "GBP")).availableBalance).toBe(2_500);
  });

  it("missing confirmation or invalid input is a 400 and credits nothing", async () => {
    const target = await makeUser();
    state.current = await makeStaff("super_admin");
    const base = { recipientUserId: String(target._id), currency: "USD", amount: "10.00", reason: "Valid reason text", idempotencyKey: "route-valid-0001", verificationCode: "123456" };
    expect((await call({ ...base, confirm: false })).status).toBe(400);
    expect((await call({ ...base, confirm: true, currency: "JPY" })).status).toBe(400);
    expect((await call({ ...base, confirm: true, amount: "-5" })).status).toBe(400);
    expect((await wallet(target._id)).availableBalance).toBe(0);
  });
});
