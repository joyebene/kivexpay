import type { Metadata } from "next";
import { CtaBand, FeatureGrid, PageHero } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "Features" };
export default function Features() {
  return (<><PageHero title="Features" text="Everything in one clear dashboard — USD wallet, funding, internal transfers, receipts and more." /><FeatureGrid /><CtaBand /></>);
}
