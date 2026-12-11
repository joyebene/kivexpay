"use client";
import { useMemo, useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/shared/states";
import { BalanceBreakdown, type WalletView } from "@/components/dashboard/balance-breakdown";
import { CurrencyTabs } from "@/components/dashboard/currency-tabs";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { useCurrency } from "@/hooks/use-currency";
import { apiFetch, ApiError, money, newKey } from "@/lib/client";
import { CURRENCY_SYMBOL } from "@/lib/utils/money";
import { WITHDRAWAL_RESTRICTED_MESSAGE, WITHDRAWAL_RESTRICTED_TITLE } from "@/lib/wallet/messages";

export default function Withdraw() {
  const toast = useToast();
  const [currency, setCurrency] = useCurrency();
  const w = useApi<{ wallets: WalletView[] }>("/api/wallet");
  const x = w.data?.wallets.find((c) => c.currency === currency);
  const [amount, setAmount] = useState(""); const [label, setLabel] = useState(""); const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false); const [restricted, setRestricted] = useState(false);
  const [needCode, setNeedCode] = useState(false); const [code, setCode] = useState(""); const [done, setDone] = useState<string | null>(null);
  const key = useMemo(() => newKey(), []); // one idempotency key per withdrawal attempt
  const valid = /^\d{1,7}(\.\d{1,2})?$/.test(amount) && Number(amount) >= 1 && label.trim().length >= 2 && details.trim().length >= 5;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await apiFetch<{ reference: string }>("/api/withdrawals", { method: "POST", json: { amount, currency, payoutLabel: label, payoutDetails: details, idempotencyKey: key, verificationCode: code || undefined } });
      setDone(r.reference); void w.reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === "withdrawal_restricted") setRestricted(true);
      else if (err instanceof ApiError && err.code === "step_up_required") { setNeedCode(true); toast("error", "Enter a verification code to confirm this withdrawal."); }
      else toast("error", err instanceof ApiError ? err.message : "Withdrawal failed");
    } finally { setBusy(false); }
  }

  if (done) return <Card className="mx-auto max-w-lg"><CardContent className="space-y-3 text-center"><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" /><h1 className="font-display text-3xl font-semibold">Withdrawal requested</h1><p className="text-slate-600">Your request <span className="font-mono">{done}</span> is being processed. You will be notified when it completes.</p></CardContent></Card>;

  return (<>
    <PageHeader title="Withdraw" description="Withdraw funds from your wallet." actions={<CurrencyTabs value={currency} onChange={setCurrency} />} />
    <BalanceBreakdown w={x} />
    <Card className="mt-5 max-w-xl"><CardContent><form onSubmit={submit} className="space-y-5">
      <Field label="Currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value as typeof currency)}><option>USD</option><option>GBP</option><option>EUR</option></Select></Field>
      <Field label={`Amount (${currency})`} hint={x ? `Available for withdrawal: ${money(x.withdrawableBalance, currency)}` : undefined}><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">{CURRENCY_SYMBOL[currency]}</span><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className="pl-7 text-lg" placeholder="0.00" required /></div></Field>
      <Field label="Payout account name"><Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} required /></Field>
      <Field label="Payout details" hint="Bank name and account number / IBAN. Stored encrypted and visible only to authorised staff."><Input value={details} onChange={(e) => setDetails(e.target.value)} maxLength={300} required autoComplete="off" /></Field>
      {needCode && <Field label="Verification code" hint="From your authenticator app, a recovery code, or an emailed code."><Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoFocus /></Field>}
      <Button type="submit" className="w-full" size="lg" loading={busy} disabled={!valid || (needCode && code.trim().length < 6)}>Request withdrawal</Button>
    </form></CardContent></Card>
    <Dialog
      open={restricted}
      onClose={() => setRestricted(false)}
      title=""
    >
      <div className="space-y-4">

        {/* Verification notification */}
        <div className="rounded-xl border-2 border-emerald-400 bg-white p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 shrink-0 text-emerald-600" />

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Verification Needed
              </h2>

              <p className="mt-2 text-sm leading-7 text-slate-700">
                {WITHDRAWAL_RESTRICTED_MESSAGE}
              </p>
            </div>
          </div>
        </div>

        {/* Account information */}
        <div className="rounded-xl bg-slate-100 p-4 space-y-5">

          {[
            ["Amount:", money(Math.round(Number(amount) * 100), currency)],
            ["Receiver:", label],
          ].map(([key, value]) => (
            <div
              key={key}
              className="flex items-start justify-between gap-4"
            >
              <span className="text-sm font-semibold text-slate-700">
                {key}
              </span>

              <span className="text-right text-sm font-medium text-slate-900 break-all">
                {value || "Not provided"}
              </span>
            </div>
          ))}

        </div>

        <Button
          className="w-full"
          onClick={() => setRestricted(false)}
        >
          Close
        </Button>

      </div>
    </Dialog>
  </>);
}