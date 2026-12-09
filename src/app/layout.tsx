import type { Metadata } from "next";
import localFont from "next/font/local";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// Fonts are self-hosted (SIL OFL: Inter, Fraunces) — no third-party font requests at runtime.
const inter = localFont({ src: "./fonts/Inter.woff2", variable: "--font-inter", display: "swap", weight: "100 900" });
const display = localFont({ src: "./fonts/Fraunces.woff2", variable: "--font-display", display: "swap", weight: "100 900" });

export const metadata: Metadata = {
  title: { default: "KivexPay — Banking Without Borders", template: "%s · KivexPay" },
  description: "Fund your USD wallet, send money to other KivexPay users, and track every transaction in one secure place.",
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
