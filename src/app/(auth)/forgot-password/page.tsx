"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { apiFetch, ApiError } from "@/lib/client";

export default function ForgotPassword() {
  const [email, setEmail] = useState(""); const [sent, setSent] = useState(false); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { await apiFetch("/api/auth/forgot-password", { method: "POST", json: { email } }); setSent(true); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong"); } finally { setBusy(false); }
  }
  if (sent) return (<div className="space-y-3"><h1 className="font-display text-3xl font-semibold">Check your email</h1><p className="text-slate-600">If an account exists for <strong>{email}</strong>, we've sent a link to reset your password. It expires in 1 hour.</p><Link href="/login" className="font-medium text-royal-700 hover:underline">Back to sign in</Link></div>);
  return (
    <form onSubmit={submit} className="space-y-5"><div><h1 className="font-display text-3xl font-semibold">Reset your password</h1><p className="mt-2 text-sm text-slate-600">Enter your email and we'll send you a reset link.</p></div>
      <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="w-full" loading={busy}>Send reset link</Button>
      <Link href="/login" className="block text-center text-sm font-medium text-royal-700 hover:underline">Back to sign in</Link></form>
  );
}
