import type { Metadata } from "next";
import { Container, CtaBand, PageHero, SecuritySection } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Security" };
export default function Security() {
  return (<><PageHero title="Security" text="How we protect your account, your identity and your money." /><SecuritySection />
    <Container className="max-w-3xl py-14"><h2 className="font-display text-2xl font-semibold">Staying safe</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6 text-slate-700"><li>Turn on two-factor authentication under Security.</li><li>Never share your password or one-time codes — KivexPay staff will never ask for them.</li><li>Only send money to people you know and trust.</li><li>Report anything suspicious through Help &amp; Support straight away.</li></ul></Container><CtaBand /></>);
}
