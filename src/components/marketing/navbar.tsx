"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { buttonVariants } from "@/components/ui/button";

const links = [["About", "/about"], ["Features", "/features"], ["How it works", "/how-it-works"], ["Security", "/security"], ["FAQs", "/faqs"], ["Contact", "/contact"]];

export function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main">
          {links.map(([l, h]) => <Link key={h} href={h} className="text-sm font-medium text-slate-600 hover:text-royal-700">{l}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className={buttonVariants({ variant: "ghost" })}>Sign in</Link>
          <Link href="/register" className={buttonVariants({ variant: "primary" })}>Open an account</Link>
        </div>
        <button className="rounded-md p-2 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
      </div>
      {open && (
        <div className="border-t border-line bg-white px-4 pb-5 pt-3 md:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            {links.map(([l, h]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="rounded-md px-2 py-3 text-sm font-medium hover:bg-muted">{l}</Link>)}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/login" className={buttonVariants({ variant: "outline" })}>Sign in</Link>
            <Link href="/register" className={buttonVariants({ variant: "primary" })}>Open account</Link>
          </div>
        </div>
      )}
    </header>
  );
}
