"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { apiFetch, ApiError, fmtDate } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type R = { id: string; email: string; status: string; reason?: string; createdAt: string };
export default function Closures() {
  const toast = useToast(); const [sel, setSel] = useState<{ r: R; decision: "approve" | "reject" } | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<R> title="Account closure requests" description="Approving closes the account; financial records are always retained." endpoint="/api/admin/closures" listKey="requests" searchKey={null} refreshToken={tick} columns={["Customer", "Reason", "Status", "Requested", ""]}
      renderRow={(r) => (<><Td>{r.email}</Td><Td className="max-w-xs truncate">{r.reason ?? "—"}</Td><Td><StatusBadge status={r.status} /></Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(r.createdAt)}</Td><Td>{r.status === "pending" && <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setSel({ r, decision: "reject" })}>Reject</Button><Button size="sm" variant="danger" onClick={() => setSel({ r, decision: "approve" })}>Approve</Button></div>}</Td></>)} />
    <SensitiveDialog open={!!sel} danger={sel?.decision === "approve"} title={`${sel?.decision === "approve" ? "Approve" : "Reject"} closure`} description={`Request from ${sel?.r.email ?? ""}.`} onClose={() => setSel(null)}
      onConfirm={async (v) => { try { await apiFetch("/api/admin/closures", { method: "POST", json: { ...v, id: sel!.r.id, decision: sel!.decision } }); toast("success", "Done"); setSel(null); setTick((t) => t + 1); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } }} />
  </>);
}
