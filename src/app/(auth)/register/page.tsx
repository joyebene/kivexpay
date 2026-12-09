"use client";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { registerSchema } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/forms/password-input";
import { apiFetch, ApiError } from "@/lib/client";
import type { z } from "zod";

type Form = z.input<typeof registerSchema>;

export default function RegisterPage() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setError("");
    try { await apiFetch("/api/auth/register", { method: "POST", json: v }); setDone(v.email); }
    catch (e) {
      if (e instanceof ApiError) {
        if (e.code === "email_taken") setFieldError("email", { message: e.message });
        e.issues?.forEach((i) => setFieldError(i.path as keyof Form, { message: i.message }));
        setError(e.message);
      } else setError("Something went wrong");
    }
  });

  if (done) return (
    <div className="space-y-4 text-center"><MailCheck className="mx-auto h-12 w-12 text-royal-600" /><h1 className="font-display text-3xl font-semibold">Check your email</h1>
      <p className="text-slate-600">We sent a verification link to <strong>{done}</strong>. Verify your email, then sign in to access funding and transfers.</p>
      <Link href="/login" className="inline-block font-medium text-royal-700 hover:underline">Continue to sign in</Link></div>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div><h1 className="font-display text-3xl font-semibold">Open your account</h1><p className="mt-2 text-sm text-slate-600">Create your KivexPay account and USD wallet.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" error={errors.firstName?.message}><Input autoComplete="given-name" {...register("firstName")} /></Field>
        <Field label="Last name" error={errors.lastName?.message}><Input autoComplete="family-name" {...register("lastName")} /></Field>
      </div>
      <Field label="Email address" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
      <Field label="Phone number" error={errors.phone?.message} hint="Include country code, e.g. +1 555 000 0000"><Input type="tel" autoComplete="tel" {...register("phone")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Country of residence" error={errors.country?.message}><Input autoComplete="country-name" {...register("country")} /></Field>
        <Field label="Date of birth" error={errors.dateOfBirth?.message}><Input type="date" autoComplete="bday" {...register("dateOfBirth")} /></Field>
      </div>
      <Field label="Residential address" error={errors.address?.message}><Input autoComplete="street-address" {...register("address")} /></Field>
      <Field label="Password" error={errors.password?.message} hint="10+ characters with upper-case, lower-case and a number"><PasswordInput autoComplete="new-password" {...register("password")} /></Field>
      <Field label="Confirm password" error={errors.confirmPassword?.message}><PasswordInput autoComplete="new-password" {...register("confirmPassword")} /></Field>
      <label className="flex items-start gap-2 text-sm text-slate-600"><input type="checkbox" className="mt-1" {...register("acceptTerms")} /><span>I agree to the <Link className="text-royal-700 underline" href="/terms" target="_blank">Terms and Conditions</Link> and <Link className="text-royal-700 underline" href="/privacy" target="_blank">Privacy Policy</Link>.</span></label>
      {errors.acceptTerms && <p role="alert" className="text-xs text-red-600">{errors.acceptTerms.message}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <Button type="submit" className="w-full" loading={isSubmitting}>Create account</Button>
      <p className="text-center text-sm text-slate-600">Already registered? <Link href="/login" className="font-medium text-royal-700 hover:underline">Sign in</Link></p>
    </form>
  );
}
