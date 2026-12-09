"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { apiFetch, ApiError, fmtDate, usd } from "@/lib/client";
import { useToast } from "@/components/ui/toast";
import type { Tx } from "@/components/dashboard/tx-table";

export default function AdminTransactions() {
  const toast = useToast(); const [rev, setRev] = useState<Tx | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<Tx> title="Transactions" description="Every transaction on the platform." endpoint="/api/admin/transactions" listKey="transactions" refreshToken={tick} searchPlaceholder="Reference or description"
      columns={["Reference", "Type", "From → To", "Amount", "Fee", "Status", "Date", ""]}
      filters={[{ key: "type", label: "Type", options: [["funding", "Funding"], ["transfer", "Transfer"], ["refund", "Refund"], ["reversal", "Reversal"], ["adjustment", "Adjustment"]] }, { key: "status", label: "Status", options: [["pending", "Pending"], ["processing", "Processing"], ["successful", "Successful"], ["failed", "Failed"], ["cancelled", "Cancelled"], ["reversed", "Reversed"]] }]}
      renderRow={(t) => (<><Td className="font-mono text-xs">{t.reference}</Td><Td className="capitalize">{t.type}</Td><Td className="text-xs">{t.sender?.name ?? "System"} → {t.recipient?.name ?? "System"}</Td><Td className="font-medium tabular-nums">{usd(t.amount)}</Td><Td className="tabular-nums">{usd(t.fee)}</Td><Td><StatusBadge status={t.status} /></Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(t.createdAt)}</Td><Td>{t.status === "successful" && ["transfer", "funding"].includes(t.type) && <Button size="sm" variant="outline" onClick={() => setRev(t)}>Reverse</Button>}</Td></>)} />
    <SensitiveDialog open={!!rev} danger title="Reverse transaction" description={rev ? `Reverses ${rev.reference} (${usd(rev.amount)}) with mirrored ledger entries. It fails safely if the recipient has already spent the funds.` : ""} onClose={() => setRev(null)}
      onConfirm={async (v) => { try { await apiFetch(`/api/admin/transactions/${rev!.id}/reverse`, { method: "POST", json: v }); toast("success", "Transaction reversed"); setRev(null); setTick((t) => t + 1); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } }} />
  </>);
}
