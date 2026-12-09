import type { Metadata } from "next";
import { CtaBand, HowItWorksSteps, PageHero, TwoUp } from "@/components/marketing/sections";
export const metadata: Metadata = { title: "How It Works" };
export default function HowItWorks() {
  return (<><PageHero title="How KivexPay works" text="From sign-up to your first transfer in a few simple steps." /><HowItWorksSteps />
    <TwoUp eyebrow="Funding" title="Adding money" text="Payments are collected on a hosted page by our payment provider." points={["Enter amount and review fee", "Pay securely with a supported method", "We verify the payment server-side", "Wallet credited and you are notified"]} />
    <TwoUp flip eyebrow="Transfers" title="Sending money" text="Only to other registered KivexPay customers." points={["Enter username, email or account ID", "Check the recipient's display name", "Confirm amount, fee and total", "Receive a receipt instantly"]} />
    <CtaBand /></>);
}
