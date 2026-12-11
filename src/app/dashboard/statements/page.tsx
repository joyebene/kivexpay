"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { downloadFile, money } from "@/lib/client";
import { useCurrency } from "@/hooks/use-currency";
import { CurrencyTabs } from "@/components/dashboard/currency-tabs";
import { useToast } from "@/components/ui/toast";

type M = { months: { month: string; from: string; to: string; opening: number; closing: number; received: number; sent: number; count: number }[] };

export default function Statements() {
  const toast = useToast();
  const [currency, setCurrency] = useCurrency();
  const { data, loading, error, reload } = useApi<M>(`/api/statements?currency=${currency}`);
  const usd = (c: number) => money(c, currency);
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [busy, setBusy] = useState("");
  async function dl(f: string, t: string, key: string) {
    setBusy(key);
    try { await downloadFile("/api/statements/generate", `KivexPay-statement-${currency}-${f}-to-${t}.pdf`, { method: "POST", json: { from: f, to: t, currency } }); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Could not generate statement"); } finally { setBusy(""); }
  }
  return (<>
    <PageHeader title="Statements" description="PDF statements generated from your ledger records, one per currency wallet." actions={<CurrencyTabs value={currency} onChange={setCurrency} />} />
    <Card className="mb-6"><CardHeader><CardTitle>Custom date range</CardTitle></CardHeader><CardContent className="flex flex-wrap items-end gap-3">
      <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      <Button disabled={!from || !to || from > to} loading={busy === "custom"} onClick={() => dl(from, to, "custom")}><Download className="h-4 w-4" />Generate PDF</Button>
    </CardContent></Card>
    <h2 className="mb-3 text-lg font-semibold">Monthly statements</h2>
    {loading ? <TableSkeleton rows={6} /> : error ? <ErrorState message={error} onRetry={reload} /> : (
      <TableWrap><Table><thead><tr><Th>Month</Th><Th className="text-right">Opening</Th><Th className="text-right">Received</Th><Th className="text-right">Sent</Th><Th className="text-right">Closing</Th><Th className="text-right">PDF</Th></tr></thead><tbody>
        {data?.months.map((m) => <tr key={m.month}><Td className="font-medium">{m.month}</Td><Td className="text-right tabular-nums">{usd(m.opening)}</Td><Td className="text-right tabular-nums text-emerald-700">{usd(m.received)}</Td><Td className="text-right tabular-nums">{usd(m.sent)}</Td><Td className="text-right font-medium tabular-nums">{usd(m.closing)}</Td><Td className="text-right"><Button size="sm" variant="outline" loading={busy === m.month} onClick={() => dl(m.from, m.to, m.month)}><Download className="h-4 w-4" /></Button></Td></tr>)}
      </tbody></Table></TableWrap>)}
  </>);
}
