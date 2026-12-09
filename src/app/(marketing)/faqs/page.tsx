import type { Metadata } from "next";
import { Container, CtaBand, Faq, PageHero } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "FAQs" };
export default function Faqs() {
  return (<><PageHero title="Frequently asked questions" /><Container className="max-w-3xl py-14"><Faq /></Container><CtaBand /></>);
}
