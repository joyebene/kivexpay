import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth/session";
import { can, isStaff, type Permission } from "@/lib/auth/rbac";
import { AdminShell } from "@/components/admin/shell";

export const dynamic = "force-dynamic";

const NAV: [string, string, Permission][] = [
  ["Overview", "/admin", "admin:access"], ["Customers", "/admin/users", "users:read"], ["Wallets", "/admin/wallets", "wallets:read"], ["Send money", "/admin/wallet-management", "wallets:fund"], ["Withdrawals", "/admin/withdrawals", "withdrawals:read"], ["Transactions", "/admin/transactions", "transactions:read"],
  ["KYC", "/admin/kyc", "kyc:read"], ["Payments", "/admin/payments", "payments:read"], ["Support", "/admin/support", "support:read"], ["Closures", "/admin/closures", "users:manage"],
  ["Announcements", "/admin/announcements", "announcements:send"], ["Audit logs", "/admin/audit", "audit:read"], ["Settings", "/admin/settings", "settings:manage"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await getAuth();
  if (!a) redirect("/login?next=/admin");
  // Server-side authorisation: non-staff never receive any admin UI.
  if (!isStaff(a.user.role)) redirect("/dashboard");
  const nav = NAV.filter(([, , p]) => can(a.user.role, p)).map(([l, h]) => ({ label: l, href: h }));
  return <AdminShell nav={nav} user={{ email: a.user.email, role: a.user.role, twoFactorEnabled: a.user.twoFactorEnabled }}>{children}</AdminShell>;
}
