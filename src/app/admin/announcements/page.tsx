"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { PageHeader } from "@/components/shared/states";
import { apiFetch, ApiError } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

export default function Announcements() {
  const toast = useToast(); const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", message: "", audience: "all", username: "", sendEmail: false });
  const valid = f.title.trim().length >= 3 && f.message.trim().length >= 5 && (f.audience !== "user" || f.username.trim());
  return (<>
    <PageHeader title="System announcements" description="Send in-app notifications (and optionally email) to customers. Customers who opted out of system emails are skipped." />
    <Card className="max-w-2xl"><CardContent className="space-y-4">
      <Field label="Audience"><Select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}><option value="all">All customers</option><option value="verified">KYC-verified customers</option><option value="unverified_kyc">Customers not yet verified</option><option value="user">One customer (by username)</option></Select></Field>
      {f.audience === "user" && <Field label="Username"><Input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>}
      <Field label="Title"><Input value={f.title} maxLength={140} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Message"><Textarea value={f.message} maxLength={1000} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.sendEmail} onChange={(e) => setF({ ...f, sendEmail: e.target.checked })} />Also send as email</label>
      <Button disabled={!valid} onClick={() => setOpen(true)}>Review and send</Button>
    </CardContent></Card>
    <SensitiveDialog open={open} title="Send announcement" description={`This will be delivered to: ${f.audience === "user" ? `@${f.username}` : f.audience.replace(/_/g, " ")}.`} onClose={() => setOpen(false)}
      onConfirm={async (v) => { try { const r = await apiFetch<{ recipients: number; emails: number }>("/api/admin/announcements", { method: "POST", json: { ...f, username: f.username || undefined, confirm: true, verificationCode: v.verificationCode } }); toast("success", `Sent to ${r.recipients} customers (${r.emails} emails queued)`); setOpen(false); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } }} />
  </>);
}
