"use client";
import { Card, CardContent } from "@/components/ui/card";
import { money, type Currency } from "@/lib/client";
import { KIVEXPAY_FUNDS_HELP, PERSONAL_FUNDS_HELP } from "@/lib/wallet/messages";

export type WalletView = { currency: Currency; totalBalance: number; personalBalance: number; kivexPayBalance: number; withdrawableBalance: number; pendingBalance?: number; status?: string; walletId?: string };

/** Total balance split into Personal funds and KivexPay funds, plus the amount that can be withdrawn directly. */
export function BalanceBreakdown({ w, hide }: { w?: WalletView | null; hide?: boolean }) {
  const f = (n?: number) => (!w ? "…" : hide ? "••••••" : money(n ?? 0, w.currency));
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card><CardContent><p className="text-sm text-slate-500">Total balance{w ? ` · ${w.currency}` : ""}</p><p className="font-display text-3xl font-semibold tabular-nums">{f(w?.totalBalance)}</p><p className="mt-2 text-xs text-slate-500">Available to spend and send.</p></CardContent></Card>
      <Card><CardContent><p className="text-sm text-slate-500">Personal funds</p><p className="font-display text-3xl font-semibold tabular-nums">{f(w?.personalBalance)}</p><p className="mt-2 text-xs text-slate-500">{PERSONAL_FUNDS_HELP}</p></CardContent></Card>
      <Card><CardContent><p className="text-sm text-slate-500">KivexPay funds</p><p className="font-display text-3xl font-semibold tabular-nums">{f(w?.kivexPayBalance)}</p><p className="mt-2 text-xs text-slate-500">{KIVEXPAY_FUNDS_HELP}</p></CardContent></Card>
      <p className="text-sm text-slate-600 md:col-span-3">Available for withdrawal: <strong className="tabular-nums">{f(w?.withdrawableBalance)}</strong></p>
    </div>
  );
}
