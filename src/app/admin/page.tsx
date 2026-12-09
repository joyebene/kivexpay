"use client";
import { AlertTriangle, CreditCard, FileCheck2, LifeBuoy, ShieldAlert, Users, Wallet, ArrowLeftRight, BadgeCheck, Banknote } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState, PageHeader, Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { usd } from "@/lib/client";

type D = { role: string; stats: Record<string, number | null>; alerts: Record<string, number | null> };

export default function AdminOverview() {
  const { data, error, loading, reload } = useApi<D>("/api/admin/dashboard");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const s = data?.stats;
  const cards: [string, number | null | undefined, React.ElementType, boolean?][] = [
    ["Registered users", s?.totalUsers, Users], ["Verified customers", s?.verifiedCustomers, BadgeCheck], ["Pending KYC", s?.pendingKyc, FileCheck2], ["Active wallets", s?.activeWallets, Wallet],
    ["Total wallet balances", s?.totalWalletBalance, Banknote, true], ["Funding volume", s?.fundingVolume, CreditCard, true], ["Internal transfer volume", s?.transferVolume, ArrowLeftRight, true],
    ["Pending payments", s?.pendingPayments, CreditCard], ["Failed payments", s?.failedPayments, AlertTriangle], ["Open support tickets", s?.openTickets, LifeBuoy], ["Suspicious activity alerts", s?.suspiciousAlerts, ShieldAlert],
  ];
  return (<>
    <PageHeader title="Admin overview" description="Platform health at a glance. Figures you lack permission for are hidden." />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(([label, v, Icon, money]) => v === null ? null : (
        <Card key={label}><CardContent className="flex items-start justify-between gap-3"><div><p className="text-sm text-slate-500">{label}</p>{loading ? <Skeleton className="mt-2 h-8 w-24" /> : <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{money ? usd(v ?? 0) : (v ?? 0).toLocaleString()}</p>}</div><span className="rounded-lg bg-royal-50 p-2 text-royal-700"><Icon className="h-5 w-5" /></span></CardContent></Card>
      ))}
    </div>
    {data && Object.values(data.alerts).some((v) => v) && (
      <Card className="mt-6 border-amber-300 bg-amber-50"><CardContent className="text-sm text-amber-900"><p className="mb-1 font-semibold">Needs attention</p><ul className="list-disc pl-5">
        {!!data.alerts.lockedAccounts && <li>{data.alerts.lockedAccounts} account(s) currently locked after repeated failed sign-ins</li>}
        {!!data.alerts.reconciliationMismatches && <li>{data.alerts.reconciliationMismatches} payment(s) with reconciliation mismatch</li>}
        {!!data.alerts.urgentTickets && <li>{data.alerts.urgentTickets} urgent support ticket(s)</li>}</ul></CardContent></Card>)}
  </>);
}
