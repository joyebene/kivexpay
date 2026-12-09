import { Logo } from "@/components/shared/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between bg-royal-900 p-12 text-white lg:flex">
        <Logo light />
        <div><h2 className="font-display text-4xl font-semibold leading-tight">Banking Without <span className="text-gold-400">Borders.</span></h2><p className="mt-4 max-w-md text-royal-100">Your trusted digital payment partner. One secure place for your USD wallet and transactions.</p></div>
        <p className="text-xs text-royal-200">KivexPay is a financial technology platform, not a bank.</p>
      </aside>
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md"><div className="mb-8 lg:hidden"><Logo /></div>{children}</div>
      </main>
    </div>
  );
}
