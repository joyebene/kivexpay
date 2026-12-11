"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDownToLine, FileText, ReceiptText, Send, Landmark } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { Pagination } from "@/components/shared/pagination";
import { BalanceBreakdown, type WalletView } from "@/components/dashboard/balance-breakdown";
import { CurrencyTabs } from "@/components/dashboard/currency-tabs";
import { useApi } from "@/hooks/use-api";
import { useCurrency } from "@/hooks/use-currency";
import { fmtDate, money } from "@/lib/client";

type W = { wallets: (WalletView & { walletId: string; status: string; ledgerBalance: number; createdAt: string; updatedAt: string })[]; wallet: { accountId: string; username: string } };
type L = { entries: { id: string; reference: string; direction: string; amount: number; balanceAfter: number; memo: string; fundingSource: string | null; createdAt: string }[]; total: number; page: number; pageSize: number };

export default function WalletPage() {
  const [page, setPage] = useState(1);
  const [currency, setCurrency] = useCurrency();
  const w = useApi<W>("/api/wallet");
  const l = useApi<L>(`/api/wallet/ledger?currency=${currency}&page=${page}&pageSize=15`);
  if (w.error) return <ErrorState message={w.error} onRetry={w.reload} />;
  const x = w.data?.wallets.find((c) => c.currency === currency);
  const q = `?currency=${currency}`;
  return (<>
    <PageHeader title="My Wallet" description="Separate USD, GBP and EUR wallets. Currencies are never mixed." actions={<CurrencyTabs value={currency} onChange={(c) => { setCurrency(c); setPage(1); }} />} />
    <BalanceBreakdown w={x} />
    <div className="mt-5 flex flex-wrap gap-2">
      <Link href={`/dashboard/add-money${q}`} className={buttonVariants({})}><ArrowDownToLine className="h-4 w-4" />Add Money</Link>
      <Link href={`/dashboard/send${q}`} className={buttonVariants({ variant: "outline" })}><Send className="h-4 w-4" />Send Money</Link>
      <Link href={`/dashboard/withdraw${q}`} className={buttonVariants({ variant: "outline" })}><Landmark className="h-4 w-4" />Withdraw</Link>
      <Link href="/dashboard/transactions" className={buttonVariants({ variant: "outline" })}><ReceiptText className="h-4 w-4" />Transaction history</Link>
      <Link href="/dashboard/statements" className={buttonVariants({ variant: "outline" })}><FileText className="h-4 w-4" />Statements</Link>
    </div>
    {x && <Card className="mt-5"><CardHeader><CardTitle>{currency} wallet details</CardTitle></CardHeader><CardContent className="grid gap-3 text-sm sm:grid-cols-2">
      {[["Wallet ID", x.walletId], ["Account ID", w.data!.wallet.accountId], ["Username", `@${w.data!.wallet.username}`], ["Currency", x.currency], ["Pending", money(x.pendingBalance ?? 0, currency)], ["Created", fmtDate(x.createdAt)], ["Last updated", fmtDate(x.updatedAt)]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-2"><span className="text-slate-500">{k}</span><span className="font-medium">{v}</span></div>)}
      <div className="flex justify-between"><span className="text-slate-500">Status</span><StatusBadge status={x.status} /></div>
    </CardContent></Card>}
    <h2 className="mb-3 mt-8 text-lg font-semibold">Ledger entries ({currency})</h2>
    {l.loading ? <TableSkeleton /> : l.error ? <ErrorState message={l.error} onRetry={l.reload} /> : !l.data?.entries.length ? <Card><EmptyState title="No ledger entries yet" /></Card> : (<>
      <TableWrap><Table><thead><tr><Th>Date</Th><Th>Reference</Th><Th>Description</Th><Th>Funds</Th><Th className="text-right">Debit</Th><Th className="text-right">Credit</Th><Th className="text-right">Balance</Th></tr></thead><tbody>
        {l.data.entries.map((e) => <tr key={e.id}><Td className="whitespace-nowrap text-slate-500">{fmtDate(e.createdAt)}</Td><Td className="font-mono text-xs">{e.reference}</Td><Td>{e.memo}</Td><Td className="text-xs text-slate-500">{e.fundingSource === "PERSONAL" ? "Personal" : e.fundingSource === "KIVEXPAY" ? "KivexPay" : "—"}</Td><Td className="text-right tabular-nums">{e.direction === "debit" ? money(e.amount, currency) : ""}</Td><Td className="text-right tabular-nums text-emerald-700">{e.direction === "credit" ? money(e.amount, currency) : ""}</Td><Td className="text-right font-medium tabular-nums">{money(e.balanceAfter, currency)}</Td></tr>)}
      </tbody></Table></TableWrap>
      <Pagination page={page} pageSize={l.data.pageSize} total={l.data.total} onPage={setPage} /></>)}
  </>);
}
