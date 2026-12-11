"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { CURRENCIES, CURRENCY_SYMBOL, type Currency } from "@/lib/utils/money";
import { useCurrency } from "@/hooks/use-currency";
import { useApi } from "@/hooks/use-api";
import { StatusBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/states";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ApiError, newKey, money } from "@/lib/client";

/** Display-only estimate; the server calculates and enforces the real fee. */
const estFee = (c: number) => Math.floor((c * 290 + 5000) / 10000) + 30;

function AddMoney() {
  const sp = useSearchParams(); const toast = useToast();
  const [amount, setAmount] = useState(""); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [currency, setCurrency] = useCurrency();
  const cfg = useApi<{ fundingCurrencies: Currency[] }>("/api/wallet");
  const enabled = cfg.data?.fundingCurrencies ?? [...CURRENCIES];
  const usd = (c: number) => money(c, currency);
  const key = useMemo(() => newKey(), [confirm]); // eslint-disable-line react-hooks/exhaustive-deps
  const cents = /^\d{1,7}(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : 0;
  const ref = sp.get("ref"); const returned = sp.get("status");

  useEffect(() => {
    if (!ref || returned !== "return") return;
    let tries = 0;
    const poll = async () => {
      try { const r = await apiFetch<{ payment: { status: string } }>(`/api/funding/${ref}?sync=1`); setStatus(r.payment.status); if (["pending", "initiated", "processing"].includes(r.payment.status) && tries++ < 10) setTimeout(poll, 3000); } catch { /* ignore */ }
    };
    void poll();
  }, [ref, returned]);

  async function start() {
    setBusy(true);
    try {
      const r = await apiFetch<{ redirectUrl: string | null; duplicate: boolean }>("/api/funding/create", { method: "POST", json: { amount, currency, method: "card", idempotencyKey: key } });
      if (r.redirectUrl) window.location.href = r.redirectUrl; else toast("success", "This funding request was already created.");
    } catch (e) { toast("error", e instanceof ApiError ? e.message : "Could not start funding"); setConfirm(false); }
    finally { setBusy(false); }
  }

  return (<>
    <PageHeader title="Add Money" description={`Fund your ${currency} wallet. Deposits become Personal funds and are credited only after your payment is verified.`} />
    {returned === "return" && <Card className="mb-5"><CardContent className="flex items-center justify-between gap-3 text-sm"><span>Checking your payment <span className="font-mono">{ref}</span>…</span>{status ? <StatusBadge status={status} /> : <span className="text-slate-400">waiting</span>}</CardContent></Card>}
    {returned === "cancelled" && <Card className="mb-5"><CardContent className="text-sm text-slate-600">Payment cancelled. Nothing was charged.</CardContent></Card>}
    <Card className="max-w-xl"><CardContent className="space-y-5">
      <Field label="Currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} aria-label="Currency">{CURRENCIES.map((c) => <option key={c} value={c} disabled={!enabled.includes(c)}>{c}{enabled.includes(c) ? "" : " (unavailable)"}</option>)}</Select></Field>
      <Field label={`Amount (${currency})`} hint={`Minimum ${usd(500)} · Maximum ${usd(1_000_000)} per funding`}>
        <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">{CURRENCY_SYMBOL[currency]}</span><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className="pl-7 text-lg" placeholder="0.00" /></div>
      </Field>
      <div><p className="mb-2 text-sm font-medium text-slate-700">Payment method</p>
        <div className="flex items-center gap-3 rounded-xl border-2 border-royal-600 bg-royal-50/50 p-4"><CreditCard className="h-5 w-5 text-royal-700" /><div className="text-sm"><p className="font-medium">Debit or credit card</p><p className="text-slate-500">Paid on a secure hosted page. Available methods depend on your location.</p></div></div></div>
      {cents >= 500 && <dl className="space-y-1.5 rounded-xl bg-muted p-4 text-sm"><div className="flex justify-between"><dt>Amount credited</dt><dd className="font-medium">{usd(cents)}</dd></div><div className="flex justify-between"><dt>Estimated fee</dt><dd className="font-medium">{usd(estFee(cents))}</dd></div><div className="flex justify-between border-t border-line pt-1.5"><dt>You pay (estimate)</dt><dd className="font-semibold">{usd(cents + estFee(cents))}</dd></div><p className="pt-1 text-xs text-slate-500">The final fee is confirmed by our servers before you pay.</p></dl>}
      <Button className="w-full" size="lg" disabled={cents < 500 || cents > 1_000_000 || !enabled.includes(currency)} onClick={() => setConfirm(true)}>Continue</Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500"><Lock className="h-3.5 w-3.5" />Card details are entered with our payment provider and never touch KivexPay servers.</p>
    </CardContent></Card>
    <Dialog open={confirm} onClose={() => !busy && setConfirm(false)} title="Review and confirm">
      <p className="text-sm text-slate-600">You are adding <strong>{usd(cents)}</strong> to your KivexPay wallet. You will be redirected to our payment provider to complete payment.</p>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirm(false)} disabled={busy}>Cancel</Button><Button onClick={start} loading={busy}>Pay securely</Button></div>
    </Dialog>
  </>);
}
export default function Page() { return <Suspense><AddMoney /></Suspense>; }
