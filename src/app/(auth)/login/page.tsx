"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/forms/password-input";
import { apiFetch, ApiError } from "@/lib/client";

const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type Challenge = { method: "totp" | "email"; reason: string; recoveryAllowed: boolean };

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const go = (role?: string) => router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : role && role !== "customer" ? "/admin" : "/dashboard");

  const onSubmit = handleSubmit(async (v) => {
    setError("");
    try {
      const r = await apiFetch<{ challenge: boolean; role?: string } & Partial<Challenge>>("/api/auth/login", { method: "POST", json: v });
      if (r.challenge) setChallenge({ method: r.method!, reason: r.reason!, recoveryAllowed: !!r.recoveryAllowed });
      else go(r.role);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Something went wrong"); }
  });

  async function verify(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { const r = await apiFetch<{ role?: string }>("/api/auth/2fa/challenge", { method: "POST", json: { code } }); go(r.role); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Verification failed"); } finally { setBusy(false); }
  }

  if (challenge) {
    return (
      <form onSubmit={verify} className="space-y-5">
        <div><h1 className="font-display text-3xl font-semibold">Verify it's you</h1>
          <p className="mt-2 text-sm text-slate-600">{challenge.method === "totp" ? "Enter the 6-digit code from your authenticator app, or one of your recovery codes." : challenge.reason === "new_device" ? "This looks like a new device. We emailed you a 6-digit code." : "We emailed you a 6-digit code."}</p></div>
        <Field label="Verification code"><Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputMode="text" autoFocus placeholder={challenge.recoveryAllowed ? "123456 or XXXXX-XXXXX" : "123456"} /></Field>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <Button type="submit" className="w-full" loading={busy} disabled={code.trim().length < 6}>Verify and sign in</Button>
      </form>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div><h1 className="font-display text-3xl font-semibold">Welcome back</h1><p className="mt-2 text-sm text-slate-600">Sign in to your KivexPay account.</p></div>
      <Field label="Email" error={errors.email?.message} htmlFor="email"><Input id="email" type="email" autoComplete="email" {...register("email")} /></Field>
      <Field label="Password" error={errors.password?.message} htmlFor="password"><PasswordInput id="password" autoComplete="current-password" {...register("password")} /></Field>
      <div className="text-right"><Link href="/forgot-password" className="text-sm font-medium text-royal-700 hover:underline">Forgot password?</Link></div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <Button type="submit" className="w-full" loading={isSubmitting}>Sign in</Button>
      <p className="text-center text-sm text-slate-600">New to KivexPay? <Link href="/register" className="font-medium text-royal-700 hover:underline">Open an account</Link></p>
    </form>
  );
}
export default function LoginPage() { return <Suspense><LoginForm /></Suspense>; }
