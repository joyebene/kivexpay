"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { ErrorState, PageHeader, Skeleton } from "@/components/shared/states";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, downloadFile, usd } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

type Profile = { profile: { firstName: string; lastName: string; email: string; phone: string; country: string; address: string; username: string; accountId: string; customerId: string; kycStatus: string; createdAt: string } };
type Kyc = { status: string; application: { rejectionReason?: string; infoRequested?: string; documentNumberLast4?: string; documentType?: string } | null; automated: boolean };
type Pref = { preferences: Record<string, { email: boolean; inApp: boolean }> };
type Closure = { checks: { balanceCents: number; pendingTransactions: number; openDisputes: number }; eligible: boolean; request: { status: string } | null };
const PREF_LABELS: Record<string, string> = { funding: "Wallet funding", transfers: "Transfers", kyc: "KYC", system: "System announcements", support: "Support" };

export default function Settings() {
  const toast = useToast();
  const prof = useApi<Profile>("/api/profile"); const kyc = useApi<Kyc>("/api/kyc/status"); const pref = useApi<Pref>("/api/notifications/preferences"); const clo = useApi<Closure>("/api/account/closure");
  const [p, setP] = useState({ phone: "", address: "", country: "" }); const [busy, setBusy] = useState("");
  const [prefs, setPrefs] = useState<Pref["preferences"] | null>(null);
  const [kycOpen, setKycOpen] = useState(false); const [closeOpen, setCloseOpen] = useState(false); const [reason, setReason] = useState("");
  useEffect(() => { if (prof.data) setP({ phone: prof.data.profile.phone, address: prof.data.profile.address, country: prof.data.profile.country }); }, [prof.data]);
  useEffect(() => { if (pref.data) setPrefs(pref.data.preferences); }, [pref.data]);
  const err = (e: unknown) => toast("error", e instanceof ApiError ? e.message : "Something went wrong");

  async function saveProfile(e: React.FormEvent) { e.preventDefault(); setBusy("p"); try { await apiFetch("/api/profile", { method: "PATCH", json: p }); toast("success", "Profile updated"); } catch (x) { err(x); } finally { setBusy(""); } }
  async function savePrefs() { setBusy("n"); try { await apiFetch("/api/notifications/preferences", { method: "PUT", json: prefs }); toast("success", "Preferences saved"); } catch (x) { err(x); } finally { setBusy(""); } }
  async function requestClose() { setBusy("c"); try { await apiFetch("/api/account/closure", { method: "POST", json: { reason: reason || undefined } }); setCloseOpen(false); toast("success", "Closure request submitted"); clo.reload(); } catch (x) { err(x); } finally { setBusy(""); } }

  if (prof.error) return <ErrorState message={prof.error} onRetry={prof.reload} />;
  const canKyc = kyc.data && ["not_started", "rejected", "requires_info"].includes(kyc.data.status);

  return (<>
    <PageHeader title="Settings" description="Profile, verification, notifications and account." />
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Profile</CardTitle></CardHeader><CardContent>{!prof.data ? <Skeleton className="h-48" /> : (<form onSubmit={saveProfile} className="space-y-4">
        <div className="grid gap-3 text-sm sm:grid-cols-2"><Info k="Name" v={`${prof.data.profile.firstName} ${prof.data.profile.lastName}`} /><Info k="Email" v={prof.data.profile.email} /><Info k="Username" v={`@${prof.data.profile.username}`} /><Info k="Account ID" v={prof.data.profile.accountId} /></div>
        <Field label="Phone"><Input value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field><Field label="Country"><Input value={p.country} onChange={(e) => setP({ ...p, country: e.target.value })} /></Field><Field label="Address"><Input value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></Field>
        <p className="text-xs text-slate-500">To change your legal name or email, contact support.</p><Button type="submit" loading={busy === "p"}>Save changes</Button></form>)}</CardContent></Card>

      <Card><CardHeader><CardTitle>Identity verification (KYC)</CardTitle>{kyc.data && <StatusBadge status={kyc.data.status} />}</CardHeader><CardContent className="space-y-3 text-sm">
        {!kyc.data ? <Skeleton className="h-24" /> : (<>
          {kyc.data.status === "not_started" && <p className="text-slate-600">Verify your identity to unlock higher transfer limits.</p>}
          {["pending", "under_review"].includes(kyc.data.status) && <p className="text-slate-600">Your documents are with our team for review. This is a manual review; we'll notify you of the outcome.</p>}
          {kyc.data.status === "verified" && <p className="text-emerald-700">Your identity is verified.</p>}
          {kyc.data.application?.rejectionReason && <p className="rounded-lg bg-red-50 p-3 text-red-700"><strong>Reason:</strong> {kyc.data.application.rejectionReason}</p>}
          {kyc.data.application?.infoRequested && <p className="rounded-lg bg-amber-50 p-3 text-amber-900"><strong>We need:</strong> {kyc.data.application.infoRequested}</p>}
          {canKyc && <Button onClick={() => setKycOpen(true)}>{kyc.data.status === "not_started" ? "Start verification" : "Resubmit information"}</Button>}
        </>)}</CardContent></Card>

      <Card><CardHeader><CardTitle>Notification preferences</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
        {!prefs ? <Skeleton className="h-32" /> : (<>
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-2"><span /><span className="text-xs font-semibold text-slate-500">Email</span><span className="text-xs font-semibold text-slate-500">In-app</span>
            {Object.entries(PREF_LABELS).map(([k, l]) => (<div key={k} className="contents"><span>{l}</span>
              <input type="checkbox" aria-label={`${l} email`} checked={prefs[k].email} onChange={(e) => setPrefs({ ...prefs, [k]: { ...prefs[k], email: e.target.checked } })} />
              <input type="checkbox" aria-label={`${l} in-app`} checked={prefs[k].inApp} onChange={(e) => setPrefs({ ...prefs, [k]: { ...prefs[k], inApp: e.target.checked } })} /></div>))}
            <span>Security &amp; account alerts</span><input type="checkbox" checked disabled aria-label="Security always on" /><input type="checkbox" checked disabled aria-label="Security always on" /></div>
          <p className="text-xs text-slate-500">Security and account alerts are mandatory and can't be turned off.</p><Button onClick={savePrefs} loading={busy === "n"}>Save preferences</Button></>)}</CardContent></Card>

      <Card><CardHeader><CardTitle>Account</CardTitle></CardHeader><CardContent className="space-y-4 text-sm">
        <Button variant="outline" onClick={() => downloadFile("/api/account/export", "kivexpay-personal-data.json").catch(err)}><Download className="h-4 w-4" />Download my personal data</Button>
        <div className="border-t border-line pt-4"><p className="font-medium">Close account</p><p className="mt-1 text-slate-600">Closing requires a zero balance, no processing transactions and no open disputes. Financial records are retained as required by law.</p>
          {clo.data?.request?.status === "pending" ? <p className="mt-3 font-medium text-amber-700">Closure request pending review.</p> : <Button className="mt-3" variant="danger" onClick={() => setCloseOpen(true)}>Request account closure</Button>}</div>
      </CardContent></Card>
    </div>

    <KycDialog open={kycOpen} onClose={() => setKycOpen(false)} onDone={() => { setKycOpen(false); kyc.reload(); prof.reload(); }} defaults={prof.data?.profile} />
    <Dialog open={closeOpen} onClose={() => setCloseOpen(false)} title="Request account closure">
      {clo.data && <ul className="space-y-1 text-sm"><li>Wallet balance: <strong>{usd(clo.data.checks.balanceCents)}</strong> {clo.data.checks.balanceCents > 0 && <span className="text-red-600">(must be $0.00)</span>}</li><li>Transactions processing: <strong>{clo.data.checks.pendingTransactions}</strong></li><li>Open disputes: <strong>{clo.data.checks.openDisputes}</strong></li></ul>}
      <div className="mt-4"><Field label="Reason (optional)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} /></Field></div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setCloseOpen(false)}>Cancel</Button><Button variant="danger" onClick={requestClose} loading={busy === "c"} disabled={!clo.data?.eligible}>Submit request</Button></div>
    </Dialog>
  </>);
}
const Info = ({ k, v }: { k: string; v: string }) => <div><p className="text-xs text-slate-500">{k}</p><p className="break-all font-medium">{v}</p></div>;

function KycDialog({ open, onClose, onDone, defaults }: { open: boolean; onClose: () => void; onDone: () => void; defaults?: Profile["profile"] }) {
  const toast = useToast(); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true);
    const fd = new FormData(e.currentTarget);
    for (const k of ["taxIdType", "taxId"]) if (!fd.get(k)) fd.delete(k);
    try { await apiFetch("/api/kyc/submit", { method: "POST", body: fd }); toast("success", "Verification submitted"); onDone(); }
    catch (x) { toast("error", x instanceof ApiError ? (x.issues?.[0] ? `${x.issues[0].path}: ${x.issues[0].message}` : x.message) : "Submission failed"); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onClose={onClose} title="Identity verification" wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full legal name"><Input name="fullLegalName" required defaultValue={defaults ? `${defaults.firstName} ${defaults.lastName}` : ""} /></Field>
          <Field label="Date of birth"><Input name="dateOfBirth" type="date" required /></Field>
          <Field label="Nationality"><Input name="nationality" required /></Field>
          <Field label="Country of residence"><Input name="country" required defaultValue={defaults?.country} /></Field>
        </div>
        <Field label="Residential address"><Input name="address" required defaultValue={defaults?.address} /></Field>
        <Field label="Phone"><Input name="phone" required defaultValue={defaults?.phone} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Document type"><Select name="documentType" required defaultValue="passport"><option value="passport">International passport</option><option value="national_id">National identity card</option><option value="drivers_licence">Driver's licence</option><option value="other_government_id">Other government ID</option></Select></Field>
          <Field label="Document number"><Input name="documentNumber" required autoComplete="off" /></Field>
          <Field label="US customers: ID type"><Select name="taxIdType" defaultValue=""><option value="">Not applicable</option><option value="ssn">SSN</option><option value="itin">ITIN</option></Select></Field>
          <Field label="SSN / ITIN" hint="Encrypted. Format 123-45-6789"><Input name="taxId" autoComplete="off" /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ID front (JPG, PNG or PDF, max 5MB)"><Input name="id_front" type="file" accept="image/jpeg,image/png,application/pdf" required /></Field>
          <Field label="ID back (if applicable)"><Input name="id_back" type="file" accept="image/jpeg,image/png,application/pdf" /></Field>
          <Field label="Selfie holding ID (optional)"><Input name="selfie" type="file" accept="image/jpeg,image/png" /></Field>
          <Field label="Proof of address (optional)"><Input name="proof_of_address" type="file" accept="image/jpeg,image/png,application/pdf" /></Field>
        </div>
        <p className="text-xs text-slate-500">Identity numbers are encrypted and documents are stored privately; only authorised reviewers can view them.</p>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Submit for review</Button></div>
      </form>
    </Dialog>
  );
}
