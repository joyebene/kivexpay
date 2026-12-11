"use client";
import { ListPage } from "@/components/admin/list-page";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { fmtDate, money } from "@/lib/client";

type P = { currency?: "USD" | "GBP" | "EUR"; id: string; reference: string; provider: string; customer: string; amount: number; fee: number; status: string; webhookStatus: string; reconciliationStatus: string; failureReason?: string; createdAt: string };
export default function Payments() {
  return <ListPage<P> title="Payments" description="Funding requests, webhook and reconciliation status." endpoint="/api/admin/payments" listKey="payments" searchPlaceholder="Payment reference"
    columns={["Reference", "Provider", "Customer", "Amount", "Status", "Webhook", "Reconciliation", "Date"]}
    filters={[{ key: "status", label: "Status", options: [["initiated", "Initiated"], ["pending", "Pending"], ["processing", "Processing"], ["successful", "Successful"], ["failed", "Failed"], ["cancelled", "Cancelled"], ["refunded", "Refunded"]] }, { key: "reconciliation", label: "Reconciliation", options: [["unreconciled", "Unreconciled"], ["reconciled", "Reconciled"], ["mismatch", "Mismatch"]] }]}
    renderRow={(p) => (<><Td className="font-mono text-xs">{p.reference}</Td><Td className="capitalize">{p.provider}</Td><Td className="text-xs">{p.customer}</Td><Td className="font-medium tabular-nums">{money(p.amount, p.currency ?? "USD")}<span className="block text-xs font-normal text-slate-500">fee {money(p.fee, p.currency ?? "USD")}</span></Td><Td><StatusBadge status={p.status} />{p.failureReason && <span className="block text-xs text-slate-500">{p.failureReason}</span>}</Td><Td><StatusBadge status={p.webhookStatus === "none" ? "unreconciled" : p.webhookStatus} /></Td><Td><StatusBadge status={p.reconciliationStatus} /></Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(p.createdAt)}</Td></>)} />;
}
