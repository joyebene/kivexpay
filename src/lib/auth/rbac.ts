import type { Role } from "@/models/User";

export const STAFF_ROLES: Role[] = ["support", "compliance", "finance", "admin", "super_admin"];

export type Permission =
  | "admin:access" | "users:read" | "users:manage" | "users:restore"
  | "wallets:read" | "wallets:manage" | "transactions:read" | "transactions:reverse"
  | "adjustments:create" | "wallets:fund" | "withdrawals:read" | "withdrawals:review" | "kyc:read" | "kyc:review" | "payments:read"
  | "support:read" | "support:manage" | "announcements:send" | "audit:read" | "settings:manage";

const MATRIX: Record<Role, Permission[]> = {
  customer: [],
  support: ["admin:access", "users:read", "transactions:read", "support:read", "support:manage"],
  compliance: ["admin:access", "users:read", "users:manage", "wallets:read", "wallets:manage", "transactions:read", "kyc:read", "kyc:review", "audit:read"],
  finance: ["admin:access", "users:read", "wallets:read", "transactions:read", "transactions:reverse", "adjustments:create", "wallets:fund", "withdrawals:read", "withdrawals:review", "payments:read", "audit:read"],
  admin: [
    "admin:access", "users:read", "users:manage", "users:restore", "wallets:read", "wallets:manage", "transactions:read",
    "kyc:read", "kyc:review", "payments:read", "support:read", "support:manage", "announcements:send", "audit:read", "withdrawals:read",
  ],
  super_admin: [
    "admin:access", "users:read", "users:manage", "users:restore", "wallets:read", "wallets:manage", "transactions:read",
    "transactions:reverse", "adjustments:create", "wallets:fund", "withdrawals:read", "withdrawals:review", "kyc:read", "kyc:review", "payments:read", "support:read", "support:manage",
    "announcements:send", "audit:read", "settings:manage",
  ],
};

export const can = (role: Role, perm: Permission) => MATRIX[role]?.includes(perm) ?? false;
export const isStaff = (role: Role) => STAFF_ROLES.includes(role);
