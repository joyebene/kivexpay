"use client";
import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/client";

function Verify() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"loading" | "ok" | "error">(token ? "loading" : "error");
  const [msg, setMsg] = useState(token ? "" : "This verification link is missing its token.");
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    apiFetch("/api/auth/verify-email", { method: "POST", json: { token } }).then(() => setState("ok")).catch((e) => { setMsg(e instanceof ApiError ? e.message : "Verification failed"); setState("error"); });
  }, [token]);
  return (
    <div className="space-y-4 text-center">
      {state === "loading" && <Loader2 className="mx-auto h-10 w-10 animate-spin text-royal-600" />}
      {state === "ok" && <><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" /><h1 className="font-display text-3xl font-semibold">Email verified</h1><p className="text-slate-600">Your email address is confirmed.</p><Link href="/dashboard" className="font-medium text-royal-700 hover:underline">Go to your dashboard</Link></>}
      {state === "error" && <><XCircle className="mx-auto h-12 w-12 text-red-500" /><h1 className="font-display text-3xl font-semibold">Link not valid</h1><p className="text-slate-600">{msg} Sign in and use "Resend verification" from your dashboard.</p><Link href="/login" className="font-medium text-royal-700 hover:underline">Sign in</Link></>}
    </div>
  );
}
export default function VerifyEmailPage() { return <Suspense><Verify /></Suspense>; }
