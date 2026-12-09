import { CtaBand, Container, FeatureGrid, Faq, Hero, HowItWorksSteps, SecuritySection, SectionHeading, TwoUp, WhyChoose } from "@/components/marketing/sections";

export default function HomePage() {
  return (
    <>
      <Hero />
      <section className="py-20"><Container>
        <SectionHeading eyebrow="Platform introduction" title="One secure place for your USD wallet" text="KivexPay was built for people whose lives don't stop at a single border — freelancers paid from overseas, families spread across locations and small businesses growing across markets. Create an account online, fund your wallet, send money to other KivexPay users and watch every transaction from one clear dashboard." />
      </Container></section>
      <HowItWorksSteps />
      <FeatureGrid />
      <TwoUp eyebrow="Wallet funding" title="Add money in minutes" text="Fund your USD wallet through supported payment methods, with fees shown before you pay." points={["Enter the USD amount you want to add", "Review the fee and total", "Pay on a secure hosted payment page", "Your wallet is credited once our servers verify the payment"]} />
      <TwoUp flip eyebrow="Internal transfers" title="Send money to other KivexPay users" text="Transfers happen inside KivexPay between registered customers — fast, traceable and receipted." points={["Find a recipient by username, email or account ID", "Confirm their verified display name", "Review the amount, fee and total", "Both wallets update instantly with a receipt for each side"]} />
      <SecuritySection />
      <WhyChoose />
      <section className="bg-muted py-20"><Container><SectionHeading eyebrow="FAQs" title="Frequently asked questions" center /><div className="mx-auto mt-10 max-w-3xl bg-white rounded-2xl"><Faq /></div></Container></section>
      <CtaBand />
    </>
  );
}
