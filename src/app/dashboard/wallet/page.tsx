"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { Pagination } from "@/components/shared/pagination";
import { useApi } from "@/hooks/use-api";
import { fmtDate, usd } from "@/lib/client";

type W = { wallet: { walletId: string; currency: string; availableBalance: number; pendingBalance: number; ledgerBalance: number; status: string; createdAt: string; updatedAt: string; accountId: string; username: string } };
type L = { entries: { id: string; reference: string; direction: string; amount: number; balanceAfter: number; memo: string; createdAt: string }[]; total: number; page: number; pageSize: number };

export default function WalletPage() {
  const [page, setPage] = useState(1);
  const w = useApi<W>("/api/wallet");
  const l = useApi<L>(`/api/wallet/ledger?page=${page}&pageSize=15`);
  if (w.error) return <ErrorState message={w.error} onRetry={w.reload} />;
  const x = w.data?.wallet;
  return (<>
    <PageHeader title="My Wallet" description="Your USD wallet and its ledger." />
    <div className="grid gap-5 md:grid-cols-3">
      <Card><CardContent><p className="text-sm text-slate-500">Available</p><p className="font-display text-3xl font-semibold">{x ? usd(x.availableBalance) : "…"}</p></CardContent></Card>
      <Card><CardContent><p className="text-sm text-slate-500">Pending</p><p className="font-display text-3xl font-semibold">{x ? usd(x.pendingBalance) : "…"}</p></CardContent></Card>
      <Card><CardContent><p className="text-sm text-slate-500">Ledger balance</p><p className="font-display text-3xl font-semibold">{x ? usd(x.ledgerBalance) : "…"}</p></CardContent></Card>
    </div>
    {x && <Card className="mt-5"><CardHeader><CardTitle>Wallet details</CardTitle></CardHeader><CardContent className="grid gap-3 text-sm sm:grid-cols-2">
      {[["Wallet ID", x.walletId], ["Account ID", x.accountId], ["Username", `@${x.username}`], ["Currency", x.currency], ["Created", fmtDate(x.createdAt)], ["Last updated", fmtDate(x.updatedAt)]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-2"><span className="text-slate-500">{k}</span><span className="font-medium">{v}</span></div>)}
      <div className="flex justify-between"><span className="text-slate-500">Status</span><StatusBadge status={x.status} /></div>
    </CardContent></Card>}
    <h2 className="mb-3 mt-8 text-lg font-semibold">Ledger entries</h2>
    {l.loading ? <TableSkeleton /> : l.error ? <ErrorState message={l.error} onRetry={l.reload} /> : !l.data?.entries.length ? <Card><EmptyState title="No ledger entries yet" /></Card> : (<>
      <TableWrap><Table><thead><tr><Th>Date</Th><Th>Reference</Th><Th>Description</Th><Th className="text-right">Debit</Th><Th className="text-right">Credit</Th><Th className="text-right">Balance</Th></tr></thead><tbody>
        {l.data.entries.map((e) => <tr key={e.id}><Td className="whitespace-nowrap text-slate-500">{fmtDate(e.createdAt)}</Td><Td className="font-mono text-xs">{e.reference}</Td><Td>{e.memo}</Td><Td className="text-right tabular-nums">{e.direction === "debit" ? usd(e.amount) : ""}</Td><Td className="text-right tabular-nums text-emerald-700">{e.direction === "credit" ? usd(e.amount) : ""}</Td><Td className="text-right font-medium tabular-nums">{usd(e.balanceAfter)}</Td></tr>)}
      </tbody></Table></TableWrap>
      <Pagination page={page} pageSize={l.data.pageSize} total={l.data.total} onPage={setPage} /></>)}
  </>);
}
