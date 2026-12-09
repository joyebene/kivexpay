"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Menu, X, LogOut, ShieldAlert } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils/cn";

export function AdminShell({ nav, user, children }: { nav: { label: string; href: string }[]; user: { email: string; role: string; twoFactorEnabled: boolean }; children: React.ReactNode }) {
  const path = usePathname(); const router = useRouter(); const [open, setOpen] = useState(false);
  const logout = async () => { await apiFetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); router.refresh(); };
  const Nav = (
    <nav className="flex h-full flex-col gap-1 p-4" aria-label="Admin">
      <div className="mb-1 px-2"><Logo href="/admin" light /></div>
      <p className="mb-5 px-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-400">Admin console</p>
      {nav.map((n) => { const active = n.href === "/admin" ? path === n.href : path.startsWith(n.href); return <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={cn("rounded-lg px-3 py-2 text-sm font-medium", active ? "bg-white/15 text-white" : "text-royal-100 hover:bg-white/10")}>{n.label}</Link>; })}
      <Link href="/dashboard" className="mt-auto rounded-lg px-3 py-2 text-sm text-royal-200 hover:bg-white/10">← Customer view</Link>
    </nav>
  );
  return (
    <div className="min-h-screen bg-muted/60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 bg-royal-900 lg:block">{Nav}</aside>
      {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-ink/60" onClick={() => setOpen(false)} /><aside className="relative h-full w-64 bg-royal-900"><button className="absolute right-3 top-3 text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X /></button>{Nav}</aside></div>}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-white px-4 sm:px-6">
          <button className="rounded p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button><span className="hidden text-sm text-slate-500 lg:block">Signed in as <strong className="text-ink">{user.email}</strong> · <span className="capitalize">{user.role.replace("_", " ")}</span></span>
          <button onClick={logout} className="flex items-center gap-2 text-sm font-medium text-red-600"><LogOut className="h-4 w-4" />Sign out</button>
        </header>
        {!user.twoFactorEnabled && <div className="flex items-center gap-2 bg-red-50 px-4 py-3 text-sm text-red-800 sm:px-6"><ShieldAlert className="h-4 w-4 shrink-0" />Staff accounts must enable two-factor authentication before using admin features. <Link href="/dashboard/security" className="font-semibold underline">Enable now</Link></div>}
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
