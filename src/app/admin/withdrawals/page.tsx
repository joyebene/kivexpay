"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { apiFetch, ApiError, fmtDate, money, type Currency } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type Row = { id: string; reference: string; status: string; currency: Currency; amount: number; owner: string; email: string; payoutLabel?: string; createdAt: string };

export default function AdminWithdrawals() {
  const toast = useToast(); const [sel, setSel] = useState<{ r: Row; decision: "complete" | "reject" } | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<Row> title="Withdrawal requests" description="Personal-funds withdrawals awaiting payout. Restricted KivexPay funds can never appear here." endpoint="/api/admin/withdrawals" listKey="withdrawals" searchKey={null} refreshToken={tick}
      columns={["Reference", "Customer", "Amount", "Payout account", "Status", "Requested", ""]}
      filters={[{ key: "status", label: "Status", options: [["pending", "Pending"], ["completed", "Completed"], ["rejected", "Rejected"]] }, { key: "currency", label: "Currency", options: [["USD", "USD"], ["GBP", "GBP"], ["EUR", "EUR"]] }]}
      renderRow={(r) => (<><Td className="font-mono text-xs">{r.reference}</Td><Td>{r.owner}<br /><span className="text-xs text-slate-500">{r.email}</span></Td><Td className="font-medium tabular-nums">{money(r.amount, r.currency)}</Td><Td>{r.payoutLabel}</Td><Td><StatusBadge status={r.status} /></Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(r.createdAt)}</Td><Td>{r.status === "pending" && <div className="flex gap-2"><Button size="sm" onClick={() => setSel({ r, decision: "complete" })}>Mark paid</Button><Button size="sm" variant="outline" onClick={() => setSel({ r, decision: "reject" })}>Reject</Button></div>}</Td></>)} />
    <SensitiveDialog open={!!sel} danger={sel?.decision === "reject"} title={sel?.decision === "complete" ? "Mark withdrawal as paid" : "Reject withdrawal"} description={sel ? `${sel.r.reference} · ${money(sel.r.amount, sel.r.currency)} for ${sel.r.owner}. ${sel.decision === "reject" ? "The amount is returned to the customer's Personal funds." : "Confirm the payout has been sent."}` : ""} onClose={() => setSel(null)}
      onConfirm={async (v) => { try { await apiFetch(`/api/admin/withdrawals/${sel!.r.id}`, { method: "POST", json: { ...v, decision: sel!.decision } }); toast("success", "Withdrawal updated"); setSel(null); setTick((t) => t + 1); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } }} />
  </>);
}
