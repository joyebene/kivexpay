"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { ErrorState, PageHeader, Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, usd } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type L = { minPerTransferCents: number; maxPerTransferCents: number; dailyLimitCents: number; monthlyLimitCents: number; twoFactorThresholdCents: number };
type S = { fees: { operation: string; percentBps: number; flatCents: number }[]; limits: { kyc_verified: L; kyc_unverified: L } };
const FIELDS: [keyof L, string][] = [["minPerTransferCents", "Min per transfer"], ["maxPerTransferCents", "Max per transfer"], ["dailyLimitCents", "Daily limit"], ["monthlyLimitCents", "Monthly limit"], ["twoFactorThresholdCents", "2FA required from"]];

export default function AdminSettings() {
  const toast = useToast(); const { data, error, reload } = useApi<S>("/api/admin/settings");
  const [fund, setFund] = useState({ percentBps: "290", flatCents: "30" }); const [xfer, setXfer] = useState({ percentBps: "0", flatCents: "0" });
  const [lim, setLim] = useState<S["limits"] | null>(null); const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!data) return;
    const g = (op: string) => data.fees.find((f) => f.operation === op);
    if (g("funding")) setFund({ percentBps: String(g("funding")!.percentBps), flatCents: String(g("funding")!.flatCents) });
    if (g("transfer")) setXfer({ percentBps: String(g("transfer")!.percentBps), flatCents: String(g("transfer")!.flatCents) });
    setLim(data.limits);
  }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const n = (s: string) => Math.max(0, Math.round(Number(s) || 0));
  return (<>
    <PageHeader title="Fees and limits" description="Super admin only. Every change is 2FA-confirmed and audited." />
    {!lim ? <Skeleton className="h-64" /> : (<div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">{([["Funding fee", fund, setFund], ["Transfer fee", xfer, setXfer]] as const).map(([t, v, set]) => (
        <Card key={t}><CardHeader><CardTitle>{t}</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-3"><Field label="Percent (basis points)" hint="290 = 2.90%"><Input inputMode="numeric" value={v.percentBps} onChange={(e) => set({ ...v, percentBps: e.target.value })} /></Field><Field label="Flat fee (cents)" hint="30 = $0.30"><Input inputMode="numeric" value={v.flatCents} onChange={(e) => set({ ...v, flatCents: e.target.value })} /></Field></CardContent></Card>))}</div>
      <div className="grid gap-5 md:grid-cols-2">{(["kyc_unverified", "kyc_verified"] as const).map((scope) => (
        <Card key={scope}><CardHeader><CardTitle>{scope === "kyc_verified" ? "Verified customers" : "Unverified customers"} — limits (cents)</CardTitle></CardHeader><CardContent className="space-y-3">{FIELDS.map(([k, l]) => <Field key={k} label={`${l} (${usd(lim[scope][k])})`}><Input inputMode="numeric" value={lim[scope][k]} onChange={(e) => setLim({ ...lim, [scope]: { ...lim[scope], [k]: n(e.target.value) } })} /></Field>)}</CardContent></Card>))}</div>
      <Button onClick={() => setOpen(true)}>Save changes</Button></div>)}
    <SensitiveDialog open={open} title="Save fees and limits" description="New fees apply immediately to future transactions." onClose={() => setOpen(false)}
      onConfirm={async (v) => { try { await apiFetch("/api/admin/settings", { method: "PUT", json: { ...v, fees: [{ operation: "funding", percentBps: n(fund.percentBps), flatCents: n(fund.flatCents), minFeeCents: 0 }, { operation: "transfer", percentBps: n(xfer.percentBps), flatCents: n(xfer.flatCents), minFeeCents: 0 }], limits: [{ scope: "kyc_verified", ...lim!.kyc_verified }, { scope: "kyc_unverified", ...lim!.kyc_unverified }] } }); toast("success", "Settings saved"); setOpen(false); reload(); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } }} />
  </>);
}
