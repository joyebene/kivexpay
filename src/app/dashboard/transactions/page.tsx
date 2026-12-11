"use client";
import { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { Pagination } from "@/components/shared/pagination";
import { TxTable, counterparty, type Tx } from "@/components/dashboard/tx-table";
import { useApi } from "@/hooks/use-api";
import { downloadFile, fmtDate, money } from "@/lib/client";

export default function Transactions() {
  const [f, setF] = useState({ q: "", type: "", status: "", currency: "", from: "", to: "", sort: "newest" });
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [sel, setSel] = useState<Tx | null>(null);
  useEffect(() => { const t = setTimeout(() => { setQ(f.q); setPage(1); }, 350); return () => clearTimeout(t); }, [f.q]);
  const params = new URLSearchParams({ page: String(page), pageSize: "15", sort: f.sort });
  if (q) params.set("q", q); if (f.currency) params.set("currency", f.currency); if (f.type) params.set("type", f.type); if (f.status) params.set("status", f.status); if (f.from) params.set("from", f.from); if (f.to) params.set("to", f.to);
  const { data, loading, error, reload } = useApi<{ transactions: Tx[]; total: number; pageSize: number }>(`/api/transactions?${params}`);
  const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); };

  return (<>
    <PageHeader title="Transactions" description="Search and filter every movement on your wallet." />
    <Card className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
      <div className="relative lg:col-span-2"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" placeholder="Search reference or description" value={f.q} onChange={(e) => setF((s) => ({ ...s, q: e.target.value }))} aria-label="Search" /></div>
      <Select value={f.currency} onChange={(e) => set("currency", e.target.value)} aria-label="Currency"><option value="">All currencies</option><option value="USD">USD</option><option value="GBP">GBP</option><option value="EUR">EUR</option></Select>
      <Select value={f.type} onChange={(e) => set("type", e.target.value)} aria-label="Type"><option value="">All types</option><option value="funding">Deposits</option><option value="transfer">Transfers</option><option value="admin_credit">Admin credits</option><option value="withdrawal">Withdrawals</option><option value="refund">Refunds</option><option value="reversal">Reversals</option><option value="fee">Fees</option></Select>
      <Select value={f.status} onChange={(e) => set("status", e.target.value)} aria-label="Status"><option value="">All statuses</option>{["pending", "processing", "successful", "failed", "cancelled", "reversed"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</Select>
      <Input type="date" value={f.from} onChange={(e) => set("from", e.target.value)} aria-label="From date" /><Input type="date" value={f.to} onChange={(e) => set("to", e.target.value)} aria-label="To date" />
      <Select value={f.sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount_desc">Amount: high to low</option><option value="amount_asc">Amount: low to high</option></Select>
    </div></Card>
    {loading ? <TableSkeleton /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.transactions.length ? <Card><EmptyState title="No transactions found" message="Try changing your filters." /></Card> : (<><TxTable rows={data.transactions} onSelect={setSel} /><Pagination page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} /></>)}
    <Dialog open={!!sel} onClose={() => setSel(null)} title="Transaction details">
      {sel && <><dl className="space-y-2 text-sm">{([["Type", sel.label], ["Reference", sel.reference], ["Status", <StatusBadge key="s" status={sel.status} />], [sel.direction === "debit" ? "Recipient" : "Sender", counterparty(sel)], ["Amount", money(sel.amount, sel.currency ?? "USD")], ["Fee", money(sel.fee, sel.currency ?? "USD")], ["Currency", sel.currency ?? "USD"], ["Funding category", sel.fundingSource === "PERSONAL" ? "Personal funds" : sel.fundingSource === "KIVEXPAY" ? "KivexPay funds" : "—"], ["Description", sel.description || "—"], ["Date", fmtDate(sel.createdAt)]] as [string, React.ReactNode][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="break-all text-right font-medium">{v}</dd></div>)}</dl>
        <Button className="mt-5 w-full" variant="outline" onClick={() => downloadFile(`/api/transactions/${sel.reference}/receipt`, `KivexPay-receipt-${sel.reference}.pdf`)}><Download className="h-4 w-4" />Download receipt (PDF)</Button></>}
    </Dialog>
  </>);
}
