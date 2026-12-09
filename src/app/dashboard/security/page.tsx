"use client";
import { useState } from "react";
import { ShieldCheck, ShieldOff, Smartphone, Mail, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/forms/password-input";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ErrorState, PageHeader, Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, fmtDate } from "@/lib/client";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { passwordSchema } from "@/lib/validation/schemas";

type Me = { user: { twoFactorEnabled: boolean; twoFactorMethod: string | null; email: string } };
type Rec = { recoveryCodesRemaining: number };
type Sess = { sessions: { id: string; ip: string; userAgent: string; createdAt: string; lastActiveAt: string; current: boolean }[] };
type Setup = { method: "totp" | "email"; secret?: string; qrDataUrl?: string };

export default function Security() {
  const toast = useToast(); const router = useRouter();
  const me = useApi<Me>("/api/auth/me"); const rec = useApi<Rec>("/api/auth/2fa/recovery"); const sess = useApi<Sess>("/api/auth/sessions");
  const [setup, setSetup] = useState<Setup | null>(null); const [code, setCode] = useState(""); const [codes, setCodes] = useState<string[] | null>(null);
  const [dis, setDis] = useState(false); const [disPw, setDisPw] = useState(""); const [disCode, setDisCode] = useState("");
  const [regen, setRegen] = useState(false); const [regenCode, setRegenCode] = useState("");
  const [cur, setCur] = useState(""); const [nw, setNw] = useState(""); const [pwCode, setPwCode] = useState(""); const [needPwCode, setNeedPwCode] = useState(false);
  const [busy, setBusy] = useState("");
  const err = (e: unknown, f = "Something went wrong") => toast("error", e instanceof ApiError ? e.message : f);

  async function start(method: "totp" | "email") { setBusy("setup"); try { setSetup(await apiFetch<Setup>("/api/auth/2fa/setup", { method: "POST", json: { method } })); setCode(""); } catch (e) { err(e); } finally { setBusy(""); } }
  async function verify() { setBusy("verify"); try { const r = await apiFetch<{ recoveryCodes: string[] }>("/api/auth/2fa/verify", { method: "POST", json: { code } }); setSetup(null); setCodes(r.recoveryCodes); me.reload(); rec.reload(); toast("success", "Two-factor authentication enabled"); } catch (e) { err(e, "Invalid code"); } finally { setBusy(""); } }
  async function disable() { setBusy("dis"); try { await apiFetch("/api/auth/2fa/disable", { method: "POST", json: { password: disPw, code: disCode } }); setDis(false); setDisPw(""); setDisCode(""); me.reload(); rec.reload(); toast("success", "Two-factor authentication disabled"); } catch (e) { err(e); } finally { setBusy(""); } }
  async function regenerate() { setBusy("regen"); try { const r = await apiFetch<{ recoveryCodes: string[] }>("/api/auth/2fa/recovery", { method: "POST", json: { code: regenCode } }); setRegen(false); setRegenCode(""); setCodes(r.recoveryCodes); rec.reload(); } catch (e) { err(e); } finally { setBusy(""); } }
  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    const v = passwordSchema.safeParse(nw); if (!v.success) return toast("error", v.error.issues[0].message);
    setBusy("pw");
    try { await apiFetch("/api/auth/change-password", { method: "POST", json: { currentPassword: cur, newPassword: nw, verificationCode: pwCode || undefined } }); setCur(""); setNw(""); setPwCode(""); setNeedPwCode(false); sess.reload(); toast("success", "Password changed. Other devices were signed out."); }
    catch (e2) { if (e2 instanceof ApiError && e2.code === "step_up_required") setNeedPwCode(true); err(e2); } finally { setBusy(""); }
  }
  async function revoke(id: string) { await apiFetch(`/api/auth/sessions/${id}`, { method: "DELETE" }).catch(err); sess.reload(); }
  async function logoutAll() { await apiFetch("/api/auth/logout-all", { method: "POST" }); router.replace("/login"); }

  if (me.error) return <ErrorState message={me.error} onRetry={me.reload} />;
  const on = me.data?.user.twoFactorEnabled;

  return (<>
    <PageHeader title="Security" description="Protect your account and money." />
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="flex items-center gap-2">{on ? <ShieldCheck className="h-5 w-5 text-emerald-600" /> : <ShieldOff className="h-5 w-5 text-amber-600" />}Two-factor authentication</CardTitle>{me.data && <Badge tone={on ? "green" : "amber"}>{on ? `On · ${me.data.user.twoFactorMethod === "totp" ? "authenticator" : "email"}` : "Off"}</Badge>}</CardHeader>
        <CardContent className="space-y-4 text-sm">
          {!me.data ? <Skeleton className="h-20" /> : on ? (<>
            <p className="text-slate-600">2FA protects sign-ins from new devices, large transfers and security changes. Unused recovery codes: <strong>{rec.data?.recoveryCodesRemaining ?? "…"}</strong>.</p>
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setRegen(true)}>Regenerate recovery codes</Button><Button variant="danger" onClick={() => setDis(true)}>Disable 2FA</Button></div>
          </>) : (<>
            <p className="text-slate-600">Add a second step when you sign in. We recommend an authenticator app (Google Authenticator, Authy, 1Password…).</p>
            <div className="flex flex-wrap gap-2"><Button onClick={() => start("totp")} loading={busy === "setup"}><Smartphone className="h-4 w-4" />Authenticator app</Button><Button variant="outline" onClick={() => start("email")}><Mail className="h-4 w-4" />Email codes</Button></div>
          </>)}
        </CardContent></Card>

      <Card><CardHeader><CardTitle>Change password</CardTitle></CardHeader><CardContent><form onSubmit={changePw} className="space-y-4">
        <Field label="Current password"><PasswordInput value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></Field>
        <Field label="New password" hint="10+ characters with upper-case, lower-case and a number"><PasswordInput value={nw} onChange={(e) => setNw(e.target.value)} autoComplete="new-password" required /></Field>
        {(needPwCode || on) && <Field label="2FA code"><Input value={pwCode} onChange={(e) => setPwCode(e.target.value)} autoComplete="one-time-code" /></Field>}
        <Button type="submit" loading={busy === "pw"}>Update password</Button></form></CardContent></Card>
    </div>

    <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Active sessions &amp; devices</h2><Button variant="outline" size="sm" onClick={logoutAll}>Sign out of all devices</Button></div>
    {!sess.data ? <Skeleton className="h-32" /> : (<TableWrap><Table><thead><tr><Th>Device</Th><Th>IP address</Th><Th>Last active</Th><Th>Signed in</Th><Th /></tr></thead><tbody>
      {sess.data.sessions.map((s) => <tr key={s.id}><Td className="max-w-[260px] truncate" title={s.userAgent}>{s.userAgent}{s.current && <Badge tone="green"> this device</Badge>}</Td><Td className="font-mono text-xs">{s.ip}</Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(s.lastActiveAt)}</Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(s.createdAt)}</Td><Td className="text-right">{!s.current && <Button size="sm" variant="outline" onClick={() => revoke(s.id)}>Revoke</Button>}</Td></tr>)}
    </tbody></Table></TableWrap>)}

    <Dialog open={!!setup} onClose={() => setSetup(null)} title={setup?.method === "totp" ? "Set up authenticator" : "Confirm email codes"}>
      {setup?.method === "totp" ? (<div className="space-y-4 text-sm"><p>Scan this QR code with your authenticator app, then enter the 6-digit code.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {setup.qrDataUrl && <img src={setup.qrDataUrl} alt="Authenticator QR code" className="mx-auto h-44 w-44" />}
        <p className="break-all rounded-lg bg-muted p-2 text-center font-mono text-xs">{setup.secret}</p></div>) : <p className="text-sm">We emailed a 6-digit code to {me.data?.user.email}. Enter it below to turn on email-based 2FA.</p>}
      <div className="mt-4"><Field label="6-digit code"><Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} autoFocus /></Field></div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setSetup(null)}>Cancel</Button><Button onClick={verify} loading={busy === "verify"} disabled={code.length !== 6}>Verify and enable</Button></div>
    </Dialog>
    <Dialog open={!!codes} onClose={() => setCodes(null)} title="Save your recovery codes">
      <p className="text-sm text-slate-600">Each code works once if you lose access to your second factor. They are shown only now — store them somewhere safe.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-muted p-4 font-mono text-sm">{codes?.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(codes?.join("\n") ?? ""); toast("success", "Copied"); }}><Copy className="h-4 w-4" />Copy</Button><Button onClick={() => setCodes(null)}>I've saved them</Button></div>
    </Dialog>
    <Dialog open={dis} onClose={() => setDis(false)} title="Disable two-factor authentication">
      <div className="space-y-4"><p className="text-sm text-slate-600">This makes your account easier to take over. Confirm with your password and a current code.</p><Field label="Password"><PasswordInput value={disPw} onChange={(e) => setDisPw(e.target.value)} /></Field><Field label="2FA or recovery code"><Input value={disCode} onChange={(e) => setDisCode(e.target.value)} /></Field></div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setDis(false)}>Cancel</Button><Button variant="danger" onClick={disable} loading={busy === "dis"} disabled={!disPw || disCode.length < 6}>Disable 2FA</Button></div>
    </Dialog>
    <Dialog open={regen} onClose={() => setRegen(false)} title="Regenerate recovery codes">
      <Field label="Current 2FA code" hint="Old recovery codes stop working immediately."><Input value={regenCode} onChange={(e) => setRegenCode(e.target.value)} autoFocus /></Field>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setRegen(false)}>Cancel</Button><Button onClick={regenerate} loading={busy === "regen"} disabled={regenCode.length < 6}>Regenerate</Button></div>
    </Dialog>
  </>);
}
