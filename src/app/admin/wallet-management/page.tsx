"use client";
import { useEffect, useMemo, useState } from "react";
import { Search, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/shared/states";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ApiError, money, newKey } from "@/lib/client";
import { CURRENCIES, CURRENCY_SYMBOL, type Currency } from "@/lib/utils/money";

type U = { id: string; name: string; email: string; username: string; accountId: string; status: string };
type Wallets = { user: U; wallets: { currency: Currency; totalBalance: number; personalBalance: number; kivexPayBalance: number }[] };

export default function WalletManagement() {
  const toast = useToast();
  const [q, setQ] = useState(""); const [results, setResults] = useState<U[]>([]); const [sel, setSel] = useState<Wallets | null>(null);
  const [currency, setCurrency] = useState<Currency>("USD"); const [amount, setAmount] = useState(""); const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false); const [code, setCode] = useState(""); const [busy, setBusy] = useState(false); const [done, setDone] = useState<string | null>(null);
  const key = useMemo(() => newKey(), [done]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => { apiFetch<{ users: U[] }>(`/api/admin/wallet-management/users?q=${encodeURIComponent(q.trim())}`).then((r) => setResults(r.users)).catch((e) => toast("error", e instanceof ApiError ? e.message : "Search failed")); }, 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(u: U) { try { setSel(await apiFetch<Wallets>(`/api/admin/wallet-management/users/${u.id}`)); setResults([]); setQ(""); setDone(null); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Could not load wallets"); } }
  const valid = !!sel && /^\d{1,7}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0 && reason.trim().length >= 10;
  const minor = valid ? Math.round(Number(amount) * 100) : 0;

  async function send() {
    setBusy(true);
    try {
      const r = await apiFetch<{ reference: string }>("/api/admin/wallet-management/send-money", { method: "POST", json: { recipientUserId: sel!.user.id, currency, amount, reason, idempotencyKey: key, verificationCode: code, confirm: true } });
      setDone(r.reference); setOpen(false); setAmount(""); setReason(""); setCode("");
      setSel(await apiFetch<Wallets>(`/api/admin/wallet-management/users/${sel!.user.id}`));
    } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed to send money"); } finally { setBusy(false); }
  }

  return (<>
    <PageHeader title="Wallet management · Send money" description="Credit any registered user. Credits are KivexPay funds: spendable and transferable, but not directly withdrawable." />
    <Card className="mb-5"><CardHeader><CardTitle>1. Find recipient</CardTitle></CardHeader><CardContent>
      <div className="relative max-w-lg"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" placeholder="Email, username, account ID (KVX…) or user ID" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setResults([]); }} aria-label="Search recipient" /></div>
      {results.length > 0 && <ul className="mt-3 max-w-lg divide-y divide-line rounded-xl border border-line">{results.map((u) => <li key={u.id}><button className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-muted" onClick={() => void pick(u)}><span><strong>{u.name}</strong> <span className="text-slate-500">@{u.username}</span><br /><span className="text-xs text-slate-500">{u.email} · {u.accountId}</span></span><span className="text-xs capitalize text-slate-500">{u.status}</span></button></li>)}</ul>}
      {sel && <div className="mt-4 rounded-xl bg-muted p-4 text-sm"><p className="font-semibold">{sel.user.name} <span className="font-normal text-slate-500">· {sel.user.email} · {sel.user.accountId}</span></p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">{sel.wallets.map((w) => <div key={w.currency} className="rounded-lg bg-white p-3"><p className="text-xs font-semibold text-slate-500">{w.currency} wallet</p><p className="text-lg font-semibold tabular-nums">{money(w.totalBalance, w.currency)}</p><p className="text-xs text-slate-500">Personal {money(w.personalBalance, w.currency)} · KivexPay {money(w.kivexPayBalance, w.currency)}</p></div>)}</div></div>}
    </CardContent></Card>

    {done && <Card className="mb-5 border-emerald-200"><CardContent className="flex items-center gap-3 text-sm"><CheckCircle2 className="h-5 w-5 text-emerald-600" />Money sent. Reference <span className="font-mono">{done}</span>.</CardContent></Card>}

    <Card className="max-w-xl"><CardHeader><CardTitle>2. Amount and reason</CardTitle></CardHeader><CardContent className="space-y-4">
      <Field label="Currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
      <Field label="Amount" hint="Works even when the recipient's balance is zero."><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">{CURRENCY_SYMBOL[currency]}</span><Input inputMode="decimal" className="pl-7" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0.00" /></div></Field>
      <Field label="Description / reason (min 10 characters, recorded in the audit log)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></Field>
      <Button className="w-full" disabled={!valid} onClick={() => { setCode(""); setOpen(true); }}>Review and confirm</Button>
    </CardContent></Card>

    <Dialog open={open} onClose={() => !busy && setOpen(false)} title="Confirm send money">
      {sel && <dl className="space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500">Recipient</dt><dd className="font-medium">{sel.user.name} ({sel.user.accountId})</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Amount</dt><dd className="text-lg font-semibold">{money(minor, currency)}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Funds type</dt><dd className="font-medium">KivexPay funds (not withdrawable)</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-slate-500">Reason</dt><dd className="text-right">{reason}</dd></div>
      </dl>}
      <div className="mt-4"><Field label="Your 2FA code" hint="Authenticator code or recovery code"><Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></Field></div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button onClick={send} loading={busy} disabled={code.trim().length < 6}>Confirm and send</Button></div>
    </Dialog>
  </>);
}
