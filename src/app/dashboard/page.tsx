"use client";
import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff, Send, ArrowDownToLine, ReceiptText, FileText, ShieldCheck, Copy } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/shared/states";
import { TxTable, type Tx } from "@/components/dashboard/tx-table";
import { useApi } from "@/hooks/use-api";
import { money } from "@/lib/client";
import { useCurrency } from "@/hooks/use-currency";
import { CurrencyTabs } from "@/components/dashboard/currency-tabs";
import { BalanceBreakdown, type WalletView } from "@/components/dashboard/balance-breakdown";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

type Data = { currency: "USD" | "GBP" | "EUR"; wallet: (WalletView & { walletId: string; ledgerBalance: number; status: string; accountId: string }) | null; totals: { received: number; sent: number }; monthly: { month: string; received: number; sent: number }[]; recent: Tx[]; kycStatus: string; twoFactorEnabled: boolean };

export default function Overview() {
  const [days, setDays] = useState("180");
  const [hide, setHide] = useState(false);
  const toast = useToast();
  const [currency, setCurrency] = useCurrency();
  const { data, error, loading, reload } = useApi<Data>(`/api/dashboard?days=${days}&currency=${currency}`);
  const usd = (c: number) => money(c, currency);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  const mask = (c: number) => (hide ? "••••••" : usd(c));
  const kycTone = data?.kycStatus === "verified" ? "text-emerald-700" : "text-amber-700";

  return (
    <>
      <PageHeader title="Overview" description={`Your ${currency} wallet at a glance.`} actions={<><CurrencyTabs value={currency} onChange={setCurrency} /><Select value={days} onChange={(e) => setDays(e.target.value)} className="w-40" aria-label="Date range"><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="180">Last 6 months</option><option value="365">Last 12 months</option></Select></>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl bg-royal-900 p-6 text-white lg:col-span-2">
          <div className="flex items-center justify-between"><p className="text-sm text-royal-100">Total balance · {currency}</p><button onClick={() => setHide((h) => !h)} aria-label={hide ? "Show balance" : "Hide balance"} className="rounded p-1 hover:bg-white/10">{hide ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div>
          {loading || !data ? <Skeleton className="mt-3 h-12 w-56 !bg-white/20" /> : <p className="mt-2 font-display text-5xl font-semibold tabular-nums">{mask(data.wallet?.totalBalance ?? 0)}</p>}
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-sm sm:grid-cols-3">
            <div><p className="text-royal-200">Pending</p><p className="font-semibold tabular-nums">{data ? mask(data.wallet?.pendingBalance ?? 0) : "—"}</p></div>
            <div><p className="text-royal-200">Received</p><p className="font-semibold tabular-nums">{data ? mask(data.totals.received) : "—"}</p></div>
            <div><p className="text-royal-200">Sent</p><p className="font-semibold tabular-nums">{data ? mask(data.totals.sent) : "—"}</p></div>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/dashboard/add-money" className={buttonVariants({ variant: "gold" })}><ArrowDownToLine className="h-4 w-4" />Add Money</Link>
            <Link href="/dashboard/send" className={buttonVariants({ variant: "outline", className: "border-white/30 bg-transparent text-white hover:bg-white/10" })}><Send className="h-4 w-4" />Send Money</Link>
            <Link href="/dashboard/withdraw" className={buttonVariants({ variant: "outline", className: "border-white/30 bg-transparent text-white hover:bg-white/10" })}>Withdraw</Link>
            <Link href="/dashboard/transactions" className={buttonVariants({ variant: "outline", className: "border-white/30 bg-transparent text-white hover:bg-white/10" })}><ReceiptText className="h-4 w-4" />Transactions</Link>
            <Link href="/dashboard/statements" className={buttonVariants({ variant: "outline", className: "border-white/30 bg-transparent text-white hover:bg-white/10" })}><FileText className="h-4 w-4" />Statement</Link>
          </div>
        </div>
        <Card><CardHeader><CardTitle>Wallet details</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
          {data?.wallet ? (<>
            <Row k="Wallet ID" v={data.wallet.walletId} /><Row k="Account ID" v={<button className="inline-flex items-center gap-1.5 font-mono hover:text-royal-700" onClick={() => { void navigator.clipboard?.writeText(data.wallet!.accountId); toast("success", "Account ID copied"); }}>{data.wallet.accountId}<Copy className="h-3.5 w-3.5" /></button>} />
            <Row k="Currency" v={currency} /><Row k="Wallet status" v={<StatusBadge status={data.wallet.status} />} />
            <div className="flex items-center justify-between border-t border-line pt-3"><span className="flex items-center gap-2 text-slate-500"><ShieldCheck className="h-4 w-4" />Identity (KYC)</span><span className={`font-medium capitalize ${kycTone}`}>{data.kycStatus.replace(/_/g, " ")}</span></div>
            {data.kycStatus !== "verified" && <Link href="/dashboard/settings" className="block text-sm font-medium text-royal-700 hover:underline">{data.kycStatus === "not_started" ? "Start verification →" : "View verification →"}</Link>}
            {!data.twoFactorEnabled && <Link href="/dashboard/security" className="block text-sm font-medium text-amber-700 hover:underline">Turn on two-factor authentication →</Link>}
          </>) : <Skeleton className="h-32" />}
        </CardContent></Card>
      </div>

      <div className="mt-5"><BalanceBreakdown w={data?.wallet} hide={hide} /></div>

      <div className="mt-5 grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3"><CardHeader><CardTitle>Monthly activity</CardTitle></CardHeader><CardContent>
          {loading ? <Skeleton className="h-64" /> : !data || data.monthly.length === 0 ? <EmptyState title="No activity yet" message="Add money or send a transfer to see your monthly activity here." /> : (
            <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.monthly.map((m) => ({ ...m, received: m.received / 100, sent: m.sent / 100 }))}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e8f0" /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${money(0, currency).replace("0.00", "")}${v}`} width={56} /><Tooltip formatter={(v) => money(Math.round(Number(v) * 100), currency)} /><Legend /><Bar dataKey="received" name="Received" fill="#17358f" radius={[4, 4, 0, 0]} /><Bar dataKey="sent" name="Sent" fill="#c9a13b" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
          )}
        </CardContent></Card>
        <Card className="lg:col-span-2"><CardHeader><CardTitle>Summary</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
          <Row k="Total funds received" v={data ? usd(data.totals.received) : "—"} /><Row k="Total funds sent" v={data ? usd(data.totals.sent) : "—"} /><Row k="Ledger balance" v={data?.wallet ? usd(data.wallet.ledgerBalance) : "—"} />
        </CardContent></Card>
      </div>

      <div className="mt-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Recent transactions</h2><Link href="/dashboard/transactions" className="text-sm font-medium text-royal-700 hover:underline">View all</Link></div>
        {loading ? <Skeleton className="h-48" /> : data && data.recent.length ? <TxTable rows={data.recent} compact /> : <Card><EmptyState title="No transactions yet" message="Your transactions will appear here." action={<Link href="/dashboard/add-money" className={buttonVariants({ size: "sm" })}>Add money</Link>} /></Card>}
      </div>
    </>
  );
}
const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex items-center justify-between gap-3"><span className="text-slate-500">{k}</span><span className="font-medium">{v}</span></div>;
