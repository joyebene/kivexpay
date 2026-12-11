"use client";
import { useState } from "react";
import { ListPage } from "@/components/admin/list-page";
import { SensitiveDialog } from "@/components/admin/sensitive-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/badge";
import { Td } from "@/components/ui/table";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError, fmtDate, money, usd, type Currency } from "@/lib/client";
import { useToast } from "@/components/ui/toast";
import { TxTable, type Tx } from "@/components/dashboard/tx-table";
import { Skeleton } from "@/components/shared/states";

type U = { id: string; customerId: string; accountId: string; username: string; name: string; email: string; role: string; status: string; kycStatus: string; emailVerified: boolean; twoFactorEnabled: boolean; country: string; createdAt: string; lastLoginAt?: string };
type Detail = { user: U & { firstName: string; lastName: string; phone: string; address: string; statusReason?: string }; wallets: { walletId: string; currency: Currency; totalBalance: number; personalBalance: number; kivexPayBalance: number; status: string }[] | null; kyc: { status: string; documentType: string; documentNumberLast4: string } | null; transactions: Tx[] };

function Profile({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data, reload } = useApi<Detail>(`/api/admin/users/${id}`);
  const [target, setTarget] = useState<"active" | "restricted" | "suspended" | null>(null);
  return (
    <Dialog open onClose={onClose} title="Customer profile" wide>
      {!data ? <Skeleton className="h-48" /> : (<div className="space-y-5 text-sm">
        <div className="grid gap-2 sm:grid-cols-2">{([["Name", `${data.user.firstName} ${data.user.lastName}`], ["Email", data.user.email], ["Username", `@${data.user.username}`], ["Account ID", data.user.accountId], ["Customer ID", data.user.customerId], ["Phone", data.user.phone], ["Country", data.user.country], ["Address", data.user.address], ["Joined", fmtDate(data.user.createdAt)], ["Last login", data.user.lastLoginAt ? fmtDate(data.user.lastLoginAt) : "—"]] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-1.5"><span className="text-slate-500">{k}</span><span className="break-all text-right font-medium">{v}</span></div>)}</div>
        <div className="flex flex-wrap gap-2"><StatusBadge status={data.user.status} /><StatusBadge status={data.user.kycStatus} /><span className="text-xs text-slate-500">{data.user.emailVerified ? "Email verified" : "Email unverified"} · 2FA {data.user.twoFactorEnabled ? "on" : "off"}</span></div>
        {data.wallets && <div className="grid gap-3 sm:grid-cols-3">{data.wallets.map((w) => <div key={w.walletId} className="rounded-xl bg-muted p-4"><p className="text-xs text-slate-500">{w.currency} wallet {w.walletId}</p><p className="font-display text-2xl font-semibold">{money(w.totalBalance, w.currency)}</p><p className="text-xs text-slate-500">Personal {money(w.personalBalance, w.currency)} · KivexPay {money(w.kivexPayBalance, w.currency)} · <StatusBadge status={w.status} /></p></div>)}</div>}
        {data.user.statusReason && <p className="text-xs text-slate-500">Status reason: {data.user.statusReason}</p>}
        <div className="flex flex-wrap gap-2">{data.user.status !== "restricted" && <Button size="sm" variant="outline" onClick={() => setTarget("restricted")}>Restrict</Button>}{data.user.status !== "suspended" && <Button size="sm" variant="danger" onClick={() => setTarget("suspended")}>Suspend</Button>}{data.user.status !== "active" && <Button size="sm" onClick={() => setTarget("active")}>Restore</Button>}</div>
        <div><p className="mb-2 font-semibold">Recent transactions</p>{data.transactions.length ? <TxTable rows={data.transactions} compact /> : <p className="text-slate-500">None.</p>}</div>
      </div>)}
      <SensitiveDialog open={!!target} danger={target === "suspended"} title={`${target ? target[0].toUpperCase() + target.slice(1) : ""} account`} description="The customer is notified. Suspending also signs them out everywhere." onClose={() => setTarget(null)}
        onConfirm={async (v) => { try { await apiFetch(`/api/admin/users/${id}`, { method: "PATCH", json: { ...v, status: target } }); toast("success", "Account updated"); setTarget(null); reload(); onChanged(); } catch (e) { toast("error", e instanceof ApiError ? e.message : "Failed"); } }} />
    </Dialog>
  );
}

export default function Users() {
  const [sel, setSel] = useState<string | null>(null); const [tick, setTick] = useState(0);
  return (<>
    <ListPage<U> title="Customers" description="Search and manage customer accounts." endpoint="/api/admin/users" listKey="users" refreshToken={tick} searchPlaceholder="Name, email, username, account ID"
      columns={["Customer", "Account ID", "Role", "Status", "KYC", "Joined", ""]}
      filters={[{ key: "status", label: "Status", options: [["active", "Active"], ["restricted", "Restricted"], ["suspended", "Suspended"], ["closed", "Closed"]] }, { key: "kyc", label: "KYC", options: [["not_started", "Not started"], ["pending", "Pending"], ["under_review", "Under review"], ["verified", "Verified"], ["rejected", "Rejected"], ["requires_info", "Needs info"]] }, { key: "role", label: "Role", options: [["customer", "Customer"], ["support", "Support"], ["compliance", "Compliance"], ["finance", "Finance"], ["admin", "Admin"], ["super_admin", "Super admin"]] }]}
      renderRow={(u) => (<><Td><p className="font-medium">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></Td><Td className="font-mono text-xs">{u.accountId}</Td><Td className="capitalize">{u.role.replace("_", " ")}</Td><Td><StatusBadge status={u.status} /></Td><Td><StatusBadge status={u.kycStatus} /></Td><Td className="whitespace-nowrap text-slate-500">{fmtDate(u.createdAt)}</Td><Td><Button size="sm" variant="outline" onClick={() => setSel(u.id)}>View</Button></Td></>)} />
    {sel && <Profile id={sel} onClose={() => setSel(null)} onChanged={() => setTick((t) => t + 1)} />}
  </>);
}
