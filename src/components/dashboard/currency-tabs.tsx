"use client";
import { CURRENCIES, CURRENCY_NAME, CURRENCY_SYMBOL, type Currency } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";

export function CurrencyTabs({ value, onChange, className }: { value: Currency; onChange: (c: Currency) => void; className?: string }) {
  return (
    <div role="tablist" aria-label="Wallet currency" className={cn("inline-flex rounded-xl border border-line bg-white p-1", className)}>
      {CURRENCIES.map((c) => (
        <button key={c} role="tab" aria-selected={c === value} title={CURRENCY_NAME[c]} onClick={() => onChange(c)}
          className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors", c === value ? "bg-royal-700 text-white" : "text-slate-600 hover:bg-muted")}>
          {CURRENCY_SYMBOL[c]} {c}
        </button>
      ))}
    </div>
  );
}
