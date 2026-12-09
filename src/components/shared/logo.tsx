import Link from "next/link";

export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="KivexPay">
      <defs><linearGradient id="kg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ecd48a" /><stop offset="1" stopColor="#a9822a" /></linearGradient></defs>
      <rect width="64" height="64" rx="14" fill="#17358f" />
      <path d="M19 15v34M19 32l17-17M25.5 29 40 49" stroke="url(#kg)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="46" cy="18" r="4" fill="url(#kg)" />
    </svg>
  );
}

export function Logo({ href = "/", light }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className={`font-display text-xl font-semibold tracking-tight ${light ? "text-white" : "text-ink"}`}>Kivex<span className="text-gold-500">Pay</span></span>
    </Link>
  );
}
