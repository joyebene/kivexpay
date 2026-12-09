import type { Metadata } from "next";
import { Container, CtaBand, PageHero } from "@/components/marketing/sections";
import { Eye, Lock, Users, HeartHandshake } from "lucide-react";

export const metadata: Metadata = { title: "About Us" };
const values = [[Eye, "Transparency", "Clear fees displayed before transactions. No hidden charges."], [Lock, "Security", "Strong encryption, two-factor authentication, account protection, and suspicious activity monitoring."], [Users, "Accessibility", "A straightforward digital payment experience with clear communication and responsive customer support."], [HeartHandshake, "Trust", "Real people behind the platform, ready to help when customers need assistance."]] as const;

export default function About() {
  return (
    <>
      <PageHero title="About KivexPay" text="Banking without borders." />
      <Container className="max-w-3xl py-14">
        <p className="text-lg leading-relaxed text-slate-700">KivexPay was built for people whose lives don't stop at a single border. Whether you're a freelancer paid by clients overseas, a family managing money across different locations, or a small business growing across markets, we provide one secure place to manage your USD wallet and transactions.</p>
        <h2 className="mt-12 font-display text-2xl font-semibold">What We Do</h2>
        <p className="mt-3 text-slate-700">We make everyday digital money management simple. You can create an account online, fund your USD wallet through supported payment methods, send money to other KivexPay users, and monitor every transaction from one clear dashboard.</p>
        <p className="mt-3 font-medium text-royal-700">No branch visits. No unnecessary paperwork. No confusing payment processes.</p>
      </Container>
      <section className="bg-muted py-16"><Container>
        <h2 className="font-display text-2xl font-semibold">What We Stand For</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2">{values.map(([Icon, t, d]) => (<div key={t} className="rounded-2xl bg-white p-6"><Icon className="h-6 w-6 text-royal-700" /><h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1.5 text-sm text-slate-600">{d}</p></div>))}</div>
      </Container></section>
      <Container className="max-w-3xl py-14">
        <h2 className="font-display text-2xl font-semibold">Our Story</h2>
        <p className="mt-3 text-slate-700">KivexPay started with a simple frustration: managing and moving money across borders was often slow, costly, and confusing.</p>
        <p className="mt-3 text-slate-700">Founded in 2019 in California, our team set out to create a simpler and more accessible digital payment experience.</p>
        <h2 className="mt-12 font-display text-2xl font-semibold">Our Promise</h2>
        <p className="mt-3 text-slate-700">Your money and personal information come first.</p>
        <p className="mt-3 rounded-xl border-l-4 border-gold-500 bg-gold-300/10 p-4 text-sm text-slate-700">KivexPay is a financial technology platform, not a bank. Wallet balances are not bank deposits and are not covered by deposit insurance.</p>
        <div className="mt-12 grid gap-6 sm:grid-cols-2">
          <div className="rounded-2xl border border-line p-6"><h2 className="font-display text-xl font-semibold">Our Mission</h2><p className="mt-2 text-sm text-slate-700">To make digital money management simple, transparent, and secure for people and businesses, so that managing payments feels as easy as sending a message.</p></div>
          <div className="rounded-2xl border border-line p-6"><h2 className="font-display text-xl font-semibold">Our Vision</h2><p className="mt-2 text-sm text-slate-700">A world where people and businesses can access trusted financial technology without unnecessary barriers, hidden fees, or complexity.</p></div>
        </div>
      </Container>
      <CtaBand />
    </>
  );
}
