"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, fmtDate } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type T = { id: string; ticketNumber: string; subject: string; category: string; status: string; priority: string; customer: string; email: string; assignedTo?: string; lastMessageAt: string };
type D = { ticket: { subject: string; status: string; priority: string; customer: string; email: string; category: string }; messages: { id: string; authorRole: string; body: string; internal: boolean; createdAt: string }[] };

function Ticket({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast(); const { data, reload } = useApi<D>(`/api/admin/support/tickets/${id}`);
  const [text, setText] = useState(""); const [internal, setInternal] = useState(false); const [busy, setBusy] = useState(false);
  const err = (e: unknown) => toast("error", e instanceof ApiError ? e.message : "Failed");
  const patch = async (json: object) => { try { await apiFetch(`/api/admin/support/tickets/${id}`, { method: "PATCH", json }); reload(); onChanged(); } catch (e) { err(e); } };
  async function reply() { setBusy(true); try { await apiFetch(`/api/admin/support/tickets/${id}/messages`, { method: "POST", json: { body: text, internal } }); setText(""); reload(); onChanged(); } catch (e) { err(e); } finally { setBusy(false); } }
  return (
    <Dialog open onClose={onClose} title={data?.ticket.subject ?? "Ticket"} wide>
      {!data ? <Skeleton className="h-40" /> : (<div className="space-y-4 text-sm">
        <p className="text-slate-500">{data.ticket.customer} · {data.ticket.email} · {data.ticket.category.replace(/_/g, " ")}</p>
        <div className="flex flex-wrap gap-2"><Select className="w-44" value={data.ticket.status} onChange={(e) => patch({ status: e.target.value })} aria-label="Status">{["open", "in_progress", "waiting_for_customer", "resolved", "closed"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}</Select><Select className="w-36" value={data.ticket.priority} onChange={(e) => patch({ priority: e.target.value })} aria-label="Priority">{["low", "medium", "high", "urgent"].map((s) => <option key={s}>{s}</option>)}</Select><Button size="sm" variant="outline" onClick={() => patch({ assignToMe: true })}>Assign to me</Button></div>
        <div className="max-h-72 space-y-2 overflow-y-auto">{data.messages.map((m) => <div key={m.id} className={`rounded-xl p-3 ${m.internal ? "bg-amber-50 ring-1 ring-amber-200" : m.authorRole === "staff" ? "bg-royal-50" : "bg-muted"}`}><p className="mb-1 text-xs font-semibold text-slate-500">{m.internal ? "Internal note" : m.authorRole === "staff" ? "Staff" : "Customer"} · {fmtDate(m.createdAt)}</p><p className="whitespace-pre-wrap">{m.body}</p></div>)}</div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply to the customer, or write an internal note…" /><div className="flex items-center justify-between"><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Internal note (not visible to customer)</label><Button onClick={reply} loading={busy} disabled={!text.trim()}>{internal ? "Add note" : "Send reply"}</Button></div></div>)}
    </Dialog>
  );
}

export default function AdminSupport() {
  const [sel, setSel] = useState<string | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<T> title="Support tickets" endpoint="/api/admin/support/tickets" listKey="tickets" refreshToken={tick} searchKey={null} columns={["Ticket", "Customer", "Category", "Priority", "Status", "Assigned", "Updated", ""]}
      filters={[{ key: "status", label: "Status", options: [["open", "Open"], ["in_progress", "In progress"], ["waiting_for_customer", "Waiting"], ["resolved", "Resolved"], ["closed", "Closed"]] }, { key: "priority", label: "Priority", options: [["urgent", "Urgent"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]] }]}
      renderRow={(t) => (<><Td><p className="font-medium">{t.subject}</p><p className="font-mono text-xs text-slate-500">{t.ticketNumber}</p></Td><Td className="text-xs">{t.customer}<br />{t.email}</Td><Td className="capitalize">{t.category.replace(/_/g, " ")}</Td><Td><StatusBadge status={t.priority} /></Td><Td><StatusBadge status={t.status} /></Td><Td className="text-xs">{t.assignedTo ?? "—"}</Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(t.lastMessageAt)}</Td><Td><Button size="sm" variant="outline" onClick={() => setSel(t.id)}>Open</Button></Td></>)} />
    {sel && <Ticket id={sel} onClose={() => setSel(null)} onChanged={() => setTick((t) => t + 1)} />}
  </>);
}
