import Link from "next/link";
import { ArrowRight, ArrowDownToLine, Send, ShieldCheck, FileText, Bell, Lock, KeyRound, Eye, UserCheck, LifeBuoy, CheckCircle2, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export const Container = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`mx-auto max-w-6xl px-4 sm:px-6 ${className}`}>{children}</div>;

export function SectionHeading({ eyebrow, title, text, center }: { eyebrow?: string; title: string; text?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-gold-600">{eyebrow}</p>}
      <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-slate-600">{text}</p>}
    </div>
  );
}

export function PageHero({ title, text }: { title: string; text?: string }) {
  return (
    <section className="bg-royal-900 text-white">
      <Container className="py-16 sm:py-20">
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
        {text && <p className="mt-4 max-w-2xl text-lg text-royal-100">{text}</p>}
      </Container>
    </section>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-royal-900 text-white">
      <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-royal-700/50 blur-3xl" aria-hidden />
      <Container className="relative grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-2">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-gold-300"><span className="h-1.5 w-1.5 rounded-full bg-gold-400" />USD digital wallet</p>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">Banking Without <span className="text-gold-400">Borders.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-royal-100">Manage your money with confidence. Fund your USD wallet, send money to other KivexPay users, and keep track of every transaction in one secure place.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className={buttonVariants({ variant: "gold", size: "lg" })}>Open an Account <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/login" className={buttonVariants({ variant: "outline", size: "lg", className: "bg-transparent border-white/25 text-white hover:bg-white/10" })}>Sign In</Link>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-md" aria-hidden>
          <div className="rounded-3xl bg-white p-6 text-ink shadow-2xl">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Available balance · USD</p>
            <p className="mt-1 font-display text-4xl font-semibold">$1,250.00</p>
            <p className="mt-1 text-xs text-slate-400">Illustration of the dashboard — not real customer data</p>
            <div className="mt-6 space-y-3 border-t border-line pt-4 text-sm">
              {[["Wallet funding", "+$500.00"], ["Sent to @maria", "-$120.00"], ["Received from @david", "+$75.00"]].map(([a, b]) => (
                <div key={a} className="flex justify-between"><span className="text-slate-600">{a}</span><span className="font-semibold">{b}</span></div>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

const features = [
  [Wallet, "USD wallet", "A dedicated US dollar wallet created the moment you register."],
  [ArrowDownToLine, "Easy funding", "Add money through supported payment methods with fees shown first."],
  [Send, "Internal transfers", "Send USD to other KivexPay users by username, email or account ID."],
  [FileText, "Receipts & statements", "Download PDF receipts and statements built from your ledger."],
  [Bell, "Instant alerts", "In-app and email notifications for every money movement."],
  [LifeBuoy, "Real support", "Open a ticket and get a reply from a person."],
] as const;

export function FeatureGrid() {
  return (
    <section className="py-20"><Container>
      <SectionHeading eyebrow="Main features" title="Everything you need to manage digital dollars" center />
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(([Icon, t, d]) => (
          <div key={t} className="rounded-2xl border border-line p-6 transition-shadow hover:shadow-md">
            <div className="mb-4 inline-flex rounded-xl bg-royal-50 p-2.5 text-royal-700"><Icon className="h-5 w-5" /></div>
            <h3 className="font-semibold">{t}</h3><p className="mt-1.5 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </div>
    </Container></section>
  );
}

const steps = [["Create your account", "Register with your details and verify your email."], ["Verify your identity", "Complete KYC to unlock higher limits."], ["Fund your wallet", "Add USD using a supported payment method."], ["Send & receive", "Transfer to other KivexPay users and track everything."]];

export function HowItWorksSteps() {
  return (
    <section className="bg-muted py-20"><Container>
      <SectionHeading eyebrow="How KivexPay works" title="Up and running in four steps" center />
      <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([t, d], i) => (
          <li key={t} className="rounded-2xl bg-white p-6">
            <span className="font-display text-3xl font-semibold text-gold-500">0{i + 1}</span>
            <h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1.5 text-sm text-slate-600">{d}</p>
          </li>
        ))}
      </ol>
    </Container></section>
  );
}

export function TwoUp({ eyebrow, title, text, points, flip }: { eyebrow: string; title: string; text: string; points: string[]; flip?: boolean }) {
  return (
    <section className="py-16"><Container className={`grid items-center gap-10 lg:grid-cols-2 ${flip ? "lg:[&>*:first-child]:order-2" : ""}`}>
      <div><SectionHeading eyebrow={eyebrow} title={title} text={text} />
        <ul className="mt-6 space-y-3">{points.map((p) => <li key={p} className="flex gap-3 text-sm"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-royal-600" />{p}</li>)}</ul>
      </div>
      <div className="rounded-3xl bg-gradient-to-br from-royal-50 to-white p-8 ring-1 ring-line"><div className="space-y-3">{points.map((p, i) => <div key={p} className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-line"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-royal-700 text-sm font-semibold text-white">{i + 1}</span><span className="text-sm font-medium">{p}</span></div>)}</div></div>
    </Container></section>
  );
}

const sec = [[Lock, "Encryption of sensitive data", "Identity numbers and authenticator secrets are encrypted at rest."], [KeyRound, "Two-factor authentication", "Authenticator app codes, email codes and one-time recovery codes."], [Eye, "Activity monitoring", "Login history, device alerts and suspicious-activity checks."], [ShieldCheck, "Hosted card payments", "Card details go straight to our payment provider — never to our servers."], [UserCheck, "Identity verification", "KYC review helps keep the platform safe for everyone."], [FileText, "Full audit trail", "Every balance change is recorded in a double-entry ledger."]] as const;

export function SecuritySection() {
  return (
    <section className="bg-royal-900 py-20 text-white"><Container>
      <SectionHeading eyebrow="Security and protection" title="Your money and data come first" text="We build security into every layer. We do not claim bank-style deposit insurance or regulatory approvals that we do not hold." center />
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {sec.map(([Icon, t, d]) => (<div key={t} className="rounded-2xl border border-white/10 bg-white/5 p-6"><Icon className="h-6 w-6 text-gold-400" /><h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1.5 text-sm text-royal-100">{d}</p></div>))}
      </div>
    </Container></section>
  );
}

const why = [["Transparent fees", "Fees are shown before you confirm. No hidden charges."], ["One currency, no surprises", "Everything is in USD — no conversion, no exchange-rate guesswork."], ["Clear records", "Searchable history with downloadable receipts and statements."], ["Human support", "A real team to help when something looks wrong."]];
export function WhyChoose() {
  return (
    <section className="py-20"><Container>
      <SectionHeading eyebrow="Why choose KivexPay" title="Simple, transparent and built for trust" />
      <div className="mt-10 grid gap-5 sm:grid-cols-2">{why.map(([t, d]) => (<div key={t} className="flex gap-4 rounded-2xl border border-line p-6"><CheckCircle2 className="h-6 w-6 shrink-0 text-gold-500" /><div><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-slate-600">{d}</p></div></div>))}</div>
    </Container></section>
  );
}

export const FAQ_ITEMS: [string, string][] = [
  ["Is KivexPay a bank?", "No. KivexPay is a financial technology platform that provides USD digital wallets. Wallet balances are not bank deposits and are not covered by deposit insurance."],
  ["Which currency do wallets use?", "All KivexPay wallets are denominated in US dollars (USD) only. We do not offer currency conversion or multi-currency wallets."],
  ["How do I add money?", "Choose Add Money, enter a USD amount, review the fee and complete payment on our payment provider's secure hosted page. Your wallet is credited only after the payment is verified by our servers. Available methods depend on our provider and your location."],
  ["Who can I send money to?", "Only other registered KivexPay customers, using their username, registered email or KivexPay account ID. We do not support bank transfers, wires or cash withdrawals."],
  ["Why do I need to verify my identity?", "Identity verification helps prevent fraud and unlocks higher transfer limits. Documents are encrypted and reviewed by authorised staff."],
  ["How is my account protected?", "We support authenticator-app two-factor authentication, email codes and recovery codes, and we alert you to new-device sign-ins."],
  ["What if I see a transaction I don't recognise?", "Open a support ticket and choose 'Unauthorized transaction' straight away. You can also change your password and sign out all devices from Security."],
  ["Are there fees?", "Fees are always displayed before you confirm. See the Fees and Charges page for the current schedule."],
];

export function Faq({ items = FAQ_ITEMS }: { items?: [string, string][] }) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line">
      {items.map(([q, a]) => (<details key={q} className="group p-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{q}<span className="text-xl text-royal-600 transition-transform group-open:rotate-45" aria-hidden>+</span></summary><p className="mt-3 text-sm leading-relaxed text-slate-600">{a}</p></details>))}
    </div>
  );
}

export function CtaBand() {
  return (
    <section className="bg-royal-700 py-16 text-white"><Container className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
      <div><h2 className="font-display text-3xl font-semibold">Ready to open your KivexPay account?</h2><p className="mt-2 text-royal-100">It takes a few minutes to register and get your USD wallet.</p></div>
      <div className="flex gap-3"><Link href="/register" className={buttonVariants({ variant: "gold", size: "lg" })}>Open an Account</Link><Link href="/login" className={buttonVariants({ variant: "outline", size: "lg", className: "border-white/30 bg-transparent text-white hover:bg-white/10" })}>Sign In</Link></div>
    </Container></section>
  );
}

export function Prose({ children }: { children: React.ReactNode }) {
  return <div className="prose-kx mx-auto max-w-3xl px-4 py-14 text-[15px] leading-relaxed text-slate-700 sm:px-6 [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">{children}</div>;
}
