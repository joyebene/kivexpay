import Link from "next/link";
import { Logo } from "@/components/shared/logo";

const cols: [string, [string, string][]][] = [
  ["Product", [["Features", "/features"], ["How it works", "/how-it-works"], ["Fees & charges", "/fees"], ["Security", "/security"]]],
  ["Company", [["About us", "/about"], ["FAQs", "/faqs"], ["Contact us", "/contact"]]],
  ["Legal", [["Terms & conditions", "/terms"], ["Privacy policy", "/privacy"], ["Cookie policy", "/cookies"], ["Acceptable use", "/acceptable-use"]]],
];

export function Footer() {
  return (
    <footer className="bg-ink text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div>
          <Logo light />
          <p className="mt-4 text-sm text-slate-400">Banking Without Borders.<br />Your Trusted Digital Payment Partner.</p>
        </div>
        {cols.map(([h, items]) => (
          <div key={h}>
            <p className="text-sm font-semibold text-white">{h}</p>
            <ul className="mt-3 space-y-2 text-sm">{items.map(([l, href]) => <li key={href}><Link href={href} className="text-slate-400 hover:text-gold-300">{l}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs leading-relaxed text-slate-500 sm:px-6">
          KivexPay is a financial technology platform, not a bank. Wallet balances are not bank deposits and are not covered by deposit insurance. All wallets are denominated in US dollars (USD) and transfers are available between KivexPay customers only. © {new Date().getFullYear()} KivexPay.
        </p>
      </div>
    </footer>
  );
}
