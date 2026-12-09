import type { Metadata } from "next";
import { Container, PageHero } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Fees and Charges" };
const rows = [["Opening an account", "Free"], ["Holding a USD wallet", "Free"], ["Adding money (card via payment provider)", "2.9% + $0.30 per funding (default schedule)"], ["Sending money to another KivexPay user", "Free (default schedule)"], ["Receiving money from a KivexPay user", "Free"], ["Statements and receipts", "Free"], ["External bank transfers / withdrawals", "Not available"]];
export default function Fees() {
  return (<><PageHero title="Fees and Charges" text="No hidden charges. The exact fee is always shown before you confirm." />
    <Container className="max-w-3xl py-14">
      <div className="overflow-hidden rounded-2xl border border-line">{rows.map(([a, b]) => (<div key={a} className="flex flex-col justify-between gap-1 border-b border-line px-5 py-4 last:border-0 sm:flex-row"><span className="font-medium">{a}</span><span className="text-slate-600">{b}</span></div>))}</div>
      <p className="mt-6 text-sm text-slate-500">All amounts are in USD. Fees are configurable by KivexPay; the fee displayed in your account at the time of a transaction always applies. Your card issuer or payment provider may apply their own charges.</p>
    </Container></>);
}
