"use client";
import { ArrowDownLeft, ArrowUpRight, Download } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { downloadFile, fmtDate, money, type Currency } from "@/lib/client";
import { Button } from "@/components/ui/button";

export type Tx = { id: string; reference: string; type: string; label: string; status: string; direction?: "debit" | "credit"; sender: { name: string } | null; recipient: { name: string } | null; amount: number; fee: number; currency?: Currency; fundingSource?: "PERSONAL" | "KIVEXPAY" | null; description?: string; createdAt: string };

export const counterparty = (t: Tx) => (t.direction === "debit" ? t.recipient?.name : t.sender?.name) ?? (t.type === "funding" ? "Card funding" : "KivexPay");

export function TxTable({ rows, onSelect, compact }: { rows: Tx[]; onSelect?: (t: Tx) => void; compact?: boolean }) {
  return (
    <TableWrap>
      <Table>
        <thead><tr><Th>Transaction</Th>{!compact && <Th>Reference</Th>}<Th>Date</Th><Th>Status</Th><Th className="text-right">Amount</Th>{!compact && <Th className="text-right">Receipt</Th>}</tr></thead>
        <tbody>
          {rows.map((t) => {
            const out = t.direction === "debit";
            return (
              <tr key={t.id} className={onSelect ? "cursor-pointer hover:bg-muted/50" : ""} onClick={() => onSelect?.(t)}>
                <Td><div className="flex items-center gap-3"><span className={`flex h-8 w-8 items-center justify-center rounded-full ${out ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}`}>{out ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}</span><div><p className="font-medium">{t.label}</p><p className="text-xs text-slate-500">{counterparty(t)}{t.fundingSource && ` · ${t.fundingSource === "PERSONAL" ? "Personal funds" : "KivexPay funds"}`}</p></div></div></Td>
                {!compact && <Td className="font-mono text-xs">{t.reference}</Td>}
                <Td className="whitespace-nowrap text-slate-500">{fmtDate(t.createdAt)}</Td>
                <Td><StatusBadge status={t.status} /></Td>
                <Td className={`text-right font-semibold tabular-nums ${out ? "" : "text-emerald-700"}`}>{out ? "-" : "+"}{money(out ? t.amount + t.fee : t.amount, t.currency ?? "USD")}</Td>
                {!compact && <Td className="text-right"><Button variant="ghost" size="icon" aria-label={`Download receipt ${t.reference}`} onClick={(e) => { e.stopPropagation(); void downloadFile(`/api/transactions/${t.reference}/receipt`, `KivexPay-receipt-${t.reference}.pdf`); }}><Download className="h-4 w-4" /></Button></Td>}
              </tr>
            );
          })}
        </tbody>
      </Table>
    </TableWrap>
  );
}
