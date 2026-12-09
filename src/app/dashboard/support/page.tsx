"use client";
import { useState } from "react";
import { Plus, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Faq } from "@/components/marketing/sections";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, fmtDate } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type T = { id: string; ticketNumber: string; subject: string; category: string; status: string; priority: string; lastMessageAt: string };
const CATS: [string, string][] = [["general", "General enquiry"], ["payment_problem", "Payment problem"], ["unauthorized_transaction", "Unauthorized transaction"], ["suspicious_activity", "Suspicious activity"], ["account_compromise", "Account compromise"], ["fraud", "Fraud"]];

function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const toast = useToast();
  const { data, error, reload } = useApi<{ ticket: T; messages: { id: string; authorRole: string; body: string; createdAt: string }[] }>(`/api/support/tickets/${id}`);
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) { e.preventDefault(); setBusy(true); try { await apiFetch(`/api/support/tickets/${id}/messages`, { method: "POST", json: { body: text } }); setText(""); reload(); } catch (er) { toast("error", er instanceof ApiError ? er.message : "Could not send"); } finally { setBusy(false); } }
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (<>
    <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-royal-700"><ArrowLeft className="h-4 w-4" />All tickets</button>
    {data && <><PageHeader title={data.ticket.subject} description={`${data.ticket.ticketNumber} · ${data.ticket.category.replace(/_/g, " ")}`} actions={<div className="flex gap-2"><StatusBadge status={data.ticket.status} /><StatusBadge status={data.ticket.priority} /></div>} />
      <div className="space-y-3">{data.messages.map((m) => <div key={m.id} className={`max-w-2xl rounded-2xl p-4 text-sm ${m.authorRole === "staff" ? "bg-royal-50" : "ml-auto bg-white ring-1 ring-line"}`}><p className="mb-1 text-xs font-semibold text-slate-500">{m.authorRole === "staff" ? "KivexPay Support" : "You"} · {fmtDate(m.createdAt)}</p><p className="whitespace-pre-wrap">{m.body}</p></div>)}</div>
      {data.ticket.status !== "closed" && <form onSubmit={send} className="mt-5 space-y-3"><Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply…" maxLength={5000} required /><Button type="submit" loading={busy} disabled={!text.trim()}>Send reply</Button></form>}</>}
  </>);
}

export default function Support() {
  const toast = useToast();
  const { data, loading, error, reload } = useApi<{ tickets: T[] }>("/api/support/tickets");
  const [open, setOpen] = useState(false); const [sel, setSel] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ subject: "", category: "general", message: "", relatedReference: "" });
  async function create(e: React.FormEvent) { e.preventDefault(); setBusy(true); try { await apiFetch("/api/support/tickets", { method: "POST", json: { ...f, relatedReference: f.relatedReference || undefined } }); setOpen(false); setF({ subject: "", category: "general", message: "", relatedReference: "" }); toast("success", "Ticket created"); reload(); } catch (er) { toast("error", er instanceof ApiError ? er.message : "Could not create ticket"); } finally { setBusy(false); } }
  if (sel) return <Thread id={sel} onBack={() => { setSel(null); reload(); }} />;
  return (<>
    <PageHeader title="Help & Support" description="Report a problem or ask us anything." actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New ticket</Button>} />
    <p className="mb-4 rounded-xl border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-amber-900">Spotted a transaction you didn't make? Open a ticket and choose <strong>Unauthorized transaction</strong> or <strong>Account compromise</strong> — these are prioritised.</p>
    {loading ? <TableSkeleton rows={3} /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.tickets.length ? <Card><EmptyState title="No tickets yet" message="Your support requests will appear here." /></Card> : (
      <Card className="divide-y divide-line">{data.tickets.map((t) => <button key={t.id} onClick={() => setSel(t.id)} className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-muted/50"><div className="min-w-0"><p className="truncate font-medium">{t.subject}</p><p className="text-xs text-slate-500">{t.ticketNumber} · {fmtDate(t.lastMessageAt)}</p></div><div className="flex shrink-0 gap-2"><StatusBadge status={t.priority} /><StatusBadge status={t.status} /></div></button>)}</Card>)}
    <h2 className="mb-3 mt-10 text-lg font-semibold">Help center</h2><Faq />
    <Dialog open={open} onClose={() => setOpen(false)} title="New support ticket" wide>
      <form onSubmit={create} className="space-y-4">
        <Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="Subject"><Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} required minLength={3} maxLength={160} /></Field>
        <Field label="Related transaction reference (optional)"><Input value={f.relatedReference} onChange={(e) => setF({ ...f, relatedReference: e.target.value })} placeholder="TRF-…" /></Field>
        <Field label="How can we help?"><Textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} required minLength={5} maxLength={5000} /></Field>
        <p className="text-xs text-slate-500">Never include passwords, one-time codes or full card numbers.</p>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Submit ticket</Button></div>
      </form>
    </Dialog>
  </>);
}
