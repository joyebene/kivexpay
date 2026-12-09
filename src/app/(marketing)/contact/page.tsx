import type { Metadata } from "next";
import { Container, PageHero } from "@/components/marketing/sections";
import { Mail, LifeBuoy } from "lucide-react";
import Link from "next/link";
export const metadata: Metadata = { title: "Contact Us" };
export const dynamic = "force-dynamic";

export default function Contact() {
  const email = process.env.SUPPORT_EMAIL || "support@yourdomain.com";
  return (<><PageHero title="Contact us" text="We're here to help." />
    <Container className="grid max-w-4xl gap-6 py-14 sm:grid-cols-2">
      <div className="rounded-2xl border border-line p-6"><Mail className="h-6 w-6 text-royal-700" /><h2 className="mt-3 font-semibold">Email</h2><p className="mt-1 text-sm text-slate-600">For general enquiries and help before you have an account.</p><a className="mt-3 inline-block font-medium text-royal-700 underline" href={`mailto:${email}`}>{email}</a></div>
      <div className="rounded-2xl border border-line p-6"><LifeBuoy className="h-6 w-6 text-royal-700" /><h2 className="mt-3 font-semibold">Customer support tickets</h2><p className="mt-1 text-sm text-slate-600">Customers can open a ticket from Help &amp; Support — the fastest way to report unauthorised transactions, fraud or payment problems.</p><Link className="mt-3 inline-block font-medium text-royal-700 underline" href="/dashboard/support">Open Help &amp; Support</Link></div>
    </Container></>);
}
