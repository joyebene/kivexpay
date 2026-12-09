"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, fmtDate } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type A = { id: string; name: string; email: string; accountId: string; country: string; documentType: string; status: string; submittedAt: string };
type D = { application: { status: string; fullLegalName: string; dateOfBirth: string; nationality: string; country: string; address: string; phone: string; documentType: string; documentNumberLast4: string; taxIdType?: string; taxIdLast4?: string; documents: { index: number; kind: string; mimeType: string }[]; internalNotes: { note: string; at: string }[]; rejectionReason?: string; email: string; provider: string } };

function Review({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast(); const { data, reload } = useApi<D>(`/api/admin/kyc/${id}`);
  const [text, setText] = useState(""); const [busy, setBusy] = useState("");
  async function act(action: string, extra: Record<string, string> = {}) {
    setBusy(action);
    try { await apiFetch(`/api/admin/kyc/${id}`, { method: "POST", json: { action, ...extra } }); toast("success", "Saved"); setText(""); reload(); onChanged(); if (["approve", "reject", "request_info"].includes(action)) onClose(); }
    catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } finally { setBusy(""); }
  }
  const a = data?.application;
  return (
    <Dialog open onClose={onClose} title="KYC review" wide>
      {!a ? <Skeleton className="h-48" /> : (<div className="space-y-4 text-sm">
        <div className="flex items-center gap-2"><StatusBadge status={a.status} /><span className="text-xs text-slate-500">Reviewer: {a.provider} (manual — no automated provider connected)</span></div>
        <div className="grid gap-2 sm:grid-cols-2">{([["Legal name", a.fullLegalName], ["Email", a.email], ["Date of birth", new Date(a.dateOfBirth).toLocaleDateString()], ["Nationality", a.nationality], ["Country", a.country], ["Phone", a.phone], ["Address", a.address], ["Document", `${a.documentType.replace(/_/g, " ")} ••••${a.documentNumberLast4}`], ...(a.taxIdType ? [["Tax ID", `${a.taxIdType.toUpperCase()} ••••${a.taxIdLast4}`]] : [])] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-1.5"><span className="text-slate-500">{k}</span><span className="text-right font-medium">{v}</span></div>)}</div>
        <div><p className="mb-1 font-semibold">Documents (access is logged)</p><div className="flex flex-wrap gap-2">{a.documents.map((d) => <a key={d.index} href={`/api/admin/kyc/${id}/documents/${d.index}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium hover:bg-muted">{d.kind.replace(/_/g, " ")}</a>)}</div></div>
        {a.internalNotes.length > 0 && <div><p className="mb-1 font-semibold">Internal notes</p><ul className="space-y-1 text-xs text-slate-600">{a.internalNotes.map((n, i) => <li key={i}>{fmtDate(n.at)} — {n.note}</li>)}</ul></div>}
        <Field label="Reason / note / information requested"><Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} /></Field>
        <div className="flex flex-wrap gap-2">
          {a.status === "pending" && <Button size="sm" variant="outline" loading={busy === "start_review"} onClick={() => act("start_review")}>Start review</Button>}
          <Button size="sm" variant="outline" disabled={!text.trim()} loading={busy === "note"} onClick={() => act("note", { note: text })}>Add note</Button>
          <Button size="sm" variant="outline" disabled={!text.trim()} loading={busy === "request_info"} onClick={() => act("request_info", { reason: text })}>Request info</Button>
          <Button size="sm" variant="danger" disabled={!text.trim()} loading={busy === "reject"} onClick={() => act("reject", { reason: text })}>Reject</Button>
          <Button size="sm" loading={busy === "approve"} onClick={() => act("approve")}>Approve</Button>
        </div></div>)}
    </Dialog>
  );
}

export default function Kyc() {
  const [sel, setSel] = useState<string | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<A> title="KYC applications" description="Oldest submissions first." endpoint="/api/admin/kyc" listKey="applications" refreshToken={tick} searchKey={null} columns={["Applicant", "Account ID", "Country", "Document", "Status", "Submitted", ""]}
      filters={[{ key: "status", label: "Status", options: [["pending", "Pending"], ["under_review", "Under review"], ["requires_info", "Needs info"], ["verified", "Verified"], ["rejected", "Rejected"]] }]}
      renderRow={(a) => (<><Td><p className="font-medium">{a.name}</p><p className="text-xs text-slate-500">{a.email}</p></Td><Td className="font-mono text-xs">{a.accountId}</Td><Td>{a.country}</Td><Td className="capitalize">{a.documentType.replace(/_/g, " ")}</Td><Td><StatusBadge status={a.status} /></Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(a.submittedAt)}</Td><Td><Button size="sm" variant="outline" onClick={() => setSel(a.id)}>Review</Button></Td></>)} />
    {sel && <Review id={sel} onClose={() => setSel(null)} onChanged={() => setTick((t) => t + 1)} />}
  </>);
}
