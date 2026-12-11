"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, HelpCircle, LayoutDashboard, LogOut, Menu, Send, Settings, ShieldCheck, Wallet, ArrowDownToLine, ReceiptText, FileText, Landmark, X, ShieldAlert } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "./notification-bell";

const nav = [
  ["Overview", "/dashboard", LayoutDashboard], ["My Wallet", "/dashboard/wallet", Wallet], ["Add Money", "/dashboard/add-money", ArrowDownToLine],
  ["Send Money", "/dashboard/send", Send], ["Withdraw", "/dashboard/withdraw", Landmark], ["Transactions", "/dashboard/transactions", ReceiptText], ["Statements", "/dashboard/statements", FileText],
  ["Notifications", "/dashboard/notifications", Bell], ["Security", "/dashboard/security", ShieldCheck], ["Help & Support", "/dashboard/support", HelpCircle], ["Settings", "/dashboard/settings", Settings],
] as const;

export function DashboardShell({ user, children }: { user: { name: string; email: string; emailVerified: boolean; role: string }; children: React.ReactNode }) {
  const path = usePathname(); const router = useRouter();
  const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false);
  const [resent, setResent] = useState(false);

  async function logout() { await apiFetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); router.refresh(); }
  async function resend() { await apiFetch("/api/auth/resend-verification", { method: "POST" }).catch(() => undefined); setResent(true); }

  const Sidebar = (
    <nav className="flex h-full flex-col gap-1 p-4" aria-label="Dashboard">
      <div className="mb-6 px-2"><Logo href="/dashboard" /></div>
      {nav.map(([label, href, Icon]) => {
        const active = href === "/dashboard" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors", active ? "bg-royal-700 text-white" : "text-slate-600 hover:bg-muted")}><Icon className="h-[18px] w-[18px]" />{label}</Link>;
      })}
      {user.role !== "customer" && <Link href="/admin" className="mt-4 flex items-center gap-3 rounded-lg border border-gold-500/40 px-3 py-2.5 text-sm font-medium text-gold-600 hover:bg-gold-300/10"><ShieldAlert className="h-[18px] w-[18px]" />Admin console</Link>}
    </nav>
  );

  return (
    <div className="min-h-screen bg-muted/50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white lg:block">{Sidebar}</aside>
      {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} /><aside className="relative h-full w-72 bg-white shadow-xl"><button className="absolute right-3 top-3 rounded p-1" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>{Sidebar}</aside></div>}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <NotificationBell />
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-muted" aria-haspopup="menu" aria-expanded={menu}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-royal-700 text-sm font-semibold text-white">{user.name.charAt(0)}</span>
                <span className="hidden text-sm font-medium sm:block">{user.name}</span>
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl border border-line bg-white p-1 shadow-lg" onMouseLeave={() => setMenu(false)}>
                  <p className="truncate px-3 py-2 text-xs text-slate-500">{user.email}</p>
                  <Link role="menuitem" href="/dashboard/settings" className="block rounded-lg px-3 py-2 text-sm hover:bg-muted" onClick={() => setMenu(false)}>Settings</Link>
                  <Link role="menuitem" href="/dashboard/security" className="block rounded-lg px-3 py-2 text-sm hover:bg-muted" onClick={() => setMenu(false)}>Security</Link>
                  <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        {!user.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-6">
            <span>Verify your email to unlock adding money and sending money.</span>
            {resent ? <span className="font-medium">Verification email sent.</span> : <Button size="sm" variant="outline" onClick={resend}>Resend verification email</Button>}
          </div>
        )}
        <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
