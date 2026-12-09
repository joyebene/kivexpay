import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth/session";
import { DashboardShell } from "@/components/dashboard/shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const a = await getAuth();
  if (!a) redirect("/login?next=/dashboard");
  const u = a.user;
  return <DashboardShell user={{ name: `${u.firstName} ${u.lastName}`, email: u.email, emailVerified: u.emailVerified, role: u.role }}>{children}</DashboardShell>;
}
