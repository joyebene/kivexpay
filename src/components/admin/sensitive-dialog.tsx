"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";

/** Confirmation for sensitive admin actions: written reason + fresh 2FA code (+ explicit confirm). */
export function SensitiveDialog({ open, title, description, danger, children, onClose, onConfirm }: { open: boolean; title: string; description: string; danger?: boolean; children?: React.ReactNode; onClose: () => void; onConfirm: (v: { reason: string; verificationCode: string; confirm: true }) => Promise<void> }) {
  const [reason, setReason] = useState(""); const [code, setCode] = useState(""); const [busy, setBusy] = useState(false);
  async function go() { setBusy(true); try { await onConfirm({ reason, verificationCode: code, confirm: true }); setReason(""); setCode(""); } finally { setBusy(false); } }
  return (
    <Dialog open={open} onClose={() => !busy && onClose()} title={title}>
      <p className="text-sm text-slate-600">{description}</p>
      <div className="mt-4 space-y-4">{children}
        <Field label="Reason (min 10 characters, recorded in the audit log)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
        <Field label="Your 2FA code" hint="Authenticator code or recovery code"><Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={danger ? "danger" : "primary"} onClick={go} loading={busy} disabled={reason.trim().length < 10 || code.trim().length < 6}>Confirm</Button></div>
    </Dialog>
  );
}
