"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { CURRENCIES, CURRENCY_SYMBOL, type Currency } from "@/lib/utils/money";
import { useCurrency } from "@/hooks/use-currency";
import { PageHeader } from "@/components/shared/states";
import { apiFetch, ApiError, downloadFile, newKey, money } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type Preview = { recipient: { displayName: string; accountId: string; username: string }; amountCents?: number; feeCents?: number; totalCents?: number };
type Done = { transaction: { reference: string; amount: number; fee: number }; recipientName: string };

export default function Send() {
  const toast = useToast();
  const [recipient, setRecipient] = useState(""); const [amount, setAmount] = useState(""); const [desc, setDesc] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null); const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false); const [code, setCode] = useState(""); const [needCode, setNeedCode] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [currency, setCurrency] = useCurrency();
  const usd = (c: number) => money(c, currency);
  const key = useMemo(() => newKey(), []); // one idempotency key per transfer attempt — retries cannot double-send
  const valid = /^\d{1,7}(\.\d{1,2})?$/.test(amount) && Number(amount) >= 1;

  async function review(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { setPreview(await apiFetch<Preview>("/api/transfers/validate-recipient", { method: "POST", json: { recipient, amount, currency } })); setOpen(true); setNeedCode(false); setCode(""); }
    catch (err) { toast("error", err instanceof ApiError ? err.message : "Could not validate recipient"); } finally { setBusy(false); }
  }
  async function confirm() {
    setBusy(true);
    try {
      const r = await apiFetch<Done>("/api/transfers", { method: "POST", json: { recipient, amount, currency, description: desc || undefined, idempotencyKey: key, verificationCode: code || undefined } });
      setDone(r); setOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "step_up_required") { setNeedCode(true); toast("error", "Enter a verification code to confirm this transfer."); }
      else { toast("error", err instanceof ApiError ? err.message : "Transfer failed"); if (!(err instanceof ApiError && err.code === "step_up_invalid")) setOpen(false); }
    } finally { setBusy(false); }
  }
  async function emailCode() { await apiFetch("/api/auth/step-up", { method: "POST" }).then(() => toast("success", "Code sent to your email")).catch((e) => toast("error", e instanceof ApiError ? e.message : "Could not send code")); }

  if (done) return (
    <Card className="mx-auto max-w-lg"><CardContent className="space-y-4 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" /><h1 className="font-display text-3xl font-semibold">Transfer sent</h1>
      <p className="text-slate-600">You sent <strong>{usd(done.transaction.amount)}</strong> to <strong>{done.recipientName}</strong>.</p>
      <p className="text-sm text-slate-500">Reference <span className="font-mono">{done.transaction.reference}</span></p>
      <div className="flex flex-wrap justify-center gap-2"><Button variant="outline" onClick={() => downloadFile(`/api/transactions/${done.transaction.reference}/receipt`, `KivexPay-receipt-${done.transaction.reference}.pdf`)}><Download className="h-4 w-4" />Receipt</Button><Link href="/dashboard/transactions" className="inline-flex h-10 items-center rounded-lg bg-royal-700 px-4 text-sm font-semibold text-white">View transactions</Link></div>
    </CardContent></Card>
  );

  return (<>
    <PageHeader title="Send Money" description={`Send ${currency} to another KivexPay customer, from your ${currency} wallet only. Money received this way is KivexPay funds and cannot be withdrawn directly.`} />
    <Card className="max-w-xl"><CardContent><form onSubmit={review} className="space-y-5">
      <Field label="Recipient" hint="Username, registered email or KivexPay account ID (KVX…)"><Input value={recipient} onChange={(e) => setRecipient(e.target.value)} required minLength={2} autoComplete="off" /></Field>
      <Field label="Currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
      <Field label={`Amount (${currency})`}><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">{CURRENCY_SYMBOL[currency]}</span><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className="pl-7 text-lg" placeholder="0.00" required /></div></Field>
      <Field label="Description (optional)"><Input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} /></Field>
      <Button type="submit" className="w-full" size="lg" loading={busy} disabled={!valid || recipient.trim().length < 2}>Review transfer</Button>
    </form></CardContent></Card>
    <Dialog open={open} onClose={() => !busy && setOpen(false)} title="Confirm transfer">
      {preview && <dl className="space-y-2 text-sm">
        <Line k="Recipient" v={preview.recipient.displayName} /><Line k="Account" v={`@${preview.recipient.username} · ${preview.recipient.accountId}`} />
        <Line k="Amount" v={usd(preview.amountCents ?? 0)} /><Line k="Fee" v={usd(preview.feeCents ?? 0)} />
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total debit</dt><dd>{usd(preview.totalCents ?? 0)}</dd></div>
        {desc && <Line k="Description" v={desc} />}
      </dl>}
      {needCode && <div className="mt-4 space-y-2"><Field label="Verification code" hint="From your authenticator app, a recovery code, or an emailed code."><Input value={code} onChange={(e) => setCode(e.target.value)} autoFocus autoComplete="one-time-code" /></Field><button type="button" onClick={emailCode} className="text-xs font-medium text-royal-700 hover:underline">Email me a code instead</button></div>}
      <p className="mt-4 text-xs text-slate-500">Transfers between KivexPay accounts are final once completed. Only send to people you trust.</p>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button onClick={confirm} loading={busy} disabled={needCode && code.trim().length < 6}>Confirm and send</Button></div>
    </Dialog>
  </>);
}
const Line = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;
