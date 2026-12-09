"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { PasswordInput } from "@/components/forms/password-input";
import { passwordSchema } from "@/lib/validation/schemas";
import { apiFetch, ApiError } from "@/lib/client";

function Form() {
  const token = useSearchParams().get("token") ?? "";
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [error, setError] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const v = passwordSchema.safeParse(pw);
    if (!v.success) return setError(v.error.issues[0].message);
    if (pw !== pw2) return setError("Passwords do not match");
    setBusy(true);
    try { await apiFetch("/api/auth/reset-password", { method: "POST", json: { token, password: pw } }); setDone(true); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong"); } finally { setBusy(false); }
  }
  if (done) return (<div className="space-y-3"><h1 className="font-display text-3xl font-semibold">Password updated</h1><p className="text-slate-600">All devices were signed out. Sign in with your new password.</p><Link href="/login" className="font-medium text-royal-700 hover:underline">Go to sign in</Link></div>);
  return (
    <form onSubmit={submit} className="space-y-5"><h1 className="font-display text-3xl font-semibold">Choose a new password</h1>
      <Field label="New password" hint="10+ characters with upper-case, lower-case and a number"><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
      <Field label="Confirm new password"><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="w-full" loading={busy} disabled={!token}>Update password</Button></form>
  );
}
export default function ResetPassword() { return <Suspense><Form /></Suspense>; }
