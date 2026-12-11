"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, fmtDate, money, type Currency } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type W = { id: string; walletId: string; currency: Currency; owner: string; email: string; accountId: string; totalBalance: number; personalBalance: number; kivexPayBalance: number; availableBalance: number; pendingBalance: number; status: string };
type Detail = { wallet: { id: string; walletId: string; currency: Currency; personalBalance: number; kivexPayBalance: number; availableBalance: number; ledgerBalance: number; status: string }; integrity: { ok: boolean; ledgerNet: number }; entries: { id: string; reference: string; direction: string; amount: number; balanceAfter: number; memo: string; createdAt: string }[] };

function WalletDialog({ w, onClose, onChanged }: { w: W; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const usd = (c: number) => money(c, w.currency);
  const { data, reload } = useApi<Detail>(`/api/admin/wallets/${w.id}?pageSize=20`);
  const [status, setStatus] = useState<string | null>(null); const [adj, setAdj] = useState(false); const [dir, setDir] = useState("credit"); const [amt, setAmt] = useState("");
  const err = (e: unknown) => toast("error", e instanceof ApiError ? e.message : "Failed");
  return (
    <Dialog open onClose={onClose} title={`Wallet ${w.walletId}`} wide>
      {!data ? <Skeleton className="h-40" /> : (<div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-3"><span className="font-display text-2xl font-semibold">{usd(data.wallet.availableBalance)}</span><span className="text-xs text-slate-500">Personal {usd(data.wallet.personalBalance)} · KivexPay {usd(data.wallet.kivexPayBalance)}</span><StatusBadge status={data.wallet.status} /><Badge tone={data.integrity.ok ? "green" : "red"}>{data.integrity.ok ? "Ledger reconciles" : "LEDGER MISMATCH"}</Badge></div>
        <p className="text-slate-500">Owner: {w.owner} · {w.email}</p>
        <div className="flex flex-wrap gap-2">{["active", "restricted", "suspended"].filter((s) => s !== data.wallet.status).map((s) => <Button key={s} size="sm" variant={s === "suspended" ? "danger" : "outline"} onClick={() => setStatus(s)}>{s === "active" ? "Unfreeze" : s === "suspended" ? "Freeze" : "Restrict"}</Button>)}<Button size="sm" variant="gold" onClick={() => setAdj(true)}>Post adjustment…</Button></div>
        <TableWrap><Table><thead><tr><Th>Date</Th><Th>Reference</Th><Th>Memo</Th><Th className="text-right">Debit</Th><Th className="text-right">Credit</Th><Th className="text-right">Balance</Th></tr></thead><tbody>{data.entries.map((e) => <tr key={e.id}><Td className="whitespace-nowrap">{fmtDate(e.createdAt)}</Td><Td className="font-mono text-xs">{e.reference}</Td><Td>{e.memo}</Td><Td className="text-right">{e.direction === "debit" ? usd(e.amount) : ""}</Td><Td className="text-right">{e.direction === "credit" ? usd(e.amount) : ""}</Td><Td className="text-right font-medium">{usd(e.balanceAfter)}</Td></tr>)}</tbody></Table></TableWrap>
        <p className="text-xs text-slate-500">Balances cannot be edited directly. Adjustments post balanced ledger entries and are audited.</p></div>)}
      <SensitiveDialog open={!!status} title={`Set wallet to ${status}`} description="Frozen/restricted wallets cannot send money." danger={status === "suspended"} onClose={() => setStatus(null)}
        onConfirm={async (v) => { try { await apiFetch(`/api/admin/wallets/${w.id}`, { method: "PATCH", json: { ...v, status } }); setStatus(null); toast("success", "Wallet updated"); reload(); onChanged(); } catch (e) { err(e); } }} />
      <SensitiveDialog open={adj} title="Post ledger adjustment" description="Creates a balanced, audited ledger entry against the system adjustments account. Debits cannot overdraw the wallet." onClose={() => setAdj(false)}
        onConfirm={async (v) => { try { await apiFetch("/api/admin/adjustments", { method: "POST", json: { ...v, walletId: w.walletId, direction: dir, amount: amt } }); setAdj(false); setAmt(""); toast("success", "Adjustment posted"); reload(); onChanged(); } catch (e) { err(e); } }}>
        <div className="grid grid-cols-2 gap-3"><Field label="Direction"><Select value={dir} onChange={(e) => setDir(e.target.value)}><option value="credit">Credit wallet</option><option value="debit">Debit wallet</option></Select></Field><Field label="Amount (USD)"><Input value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" /></Field></div>
      </SensitiveDialog>
    </Dialog>
  );
}

export default function Wallets() {
  const [sel, setSel] = useState<W | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<W> title="Wallets" description="Review balances and ledger activity." endpoint="/api/admin/wallets" listKey="wallets" refreshToken={tick} columns={["Wallet", "Owner", "Currency", "Total", "Personal", "KivexPay", "Status", ""]} searchPlaceholder="Wallet ID, owner, email"
      filters={[{ key: "currency", label: "Currency", options: [["USD", "USD"], ["GBP", "GBP"], ["EUR", "EUR"]] }, { key: "status", label: "Status", options: [["active", "Active"], ["restricted", "Restricted"], ["suspended", "Suspended"], ["closed", "Closed"]] }]}
      renderRow={(w) => (<><Td className="font-mono text-xs">{w.walletId}</Td><Td><p className="font-medium">{w.owner}</p><p className="text-xs text-slate-500">{w.email}</p></Td><Td>{w.currency}</Td><Td className="font-medium tabular-nums">{money(w.availableBalance, w.currency)}</Td><Td className="tabular-nums">{money(w.personalBalance, w.currency)}</Td><Td className="tabular-nums">{money(w.kivexPayBalance, w.currency)}</Td><Td><StatusBadge status={w.status} /></Td><Td><Button size="sm" variant="outline" onClick={() => setSel(w)}>Open</Button></Td></>)} />
    {sel && <WalletDialog w={sel} onClose={() => setSel(null)} onChanged={() => setTick((t) => t + 1)} />}
  </>);
}
