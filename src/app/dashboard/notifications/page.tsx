"use client";
import Link from "next/link";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { Pagination } from "@/components/shared/pagination";
import { useApi } from "@/hooks/use-api";
import { apiFetch, fmtDate } from "@/lib/client";

type N = { id: string; category: string; title: string; message: string; link?: string; read: boolean; createdAt: string };

export default function Notifications() {
  const [page, setPage] = useState(1); const [cat, setCat] = useState(""); const [unread, setUnread] = useState(false);
  const { data, loading, error, reload } = useApi<{ notifications: N[]; total: number; unread: number; pageSize: number }>(`/api/notifications?page=${page}&pageSize=20${cat ? `&category=${cat}` : ""}${unread ? "&unread=1" : ""}`);
  const mark = async (id: string) => { await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }); reload(); };
  const del = async (id: string) => { await apiFetch(`/api/notifications/${id}`, { method: "DELETE" }); reload(); };
  const markAll = async () => { await apiFetch("/api/notifications/read-all", { method: "PATCH" }); reload(); };
  return (<>
    <PageHeader title="Notifications" description={data ? `${data.unread} unread` : ""} actions={<Button variant="outline" onClick={markAll} disabled={!data?.unread}>Mark all as read</Button>} />
    <div className="mb-4 flex flex-wrap gap-3">
      <Select className="w-52" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Category"><option value="">All categories</option><option value="account">Account</option><option value="security">Security</option><option value="funding">Wallet funding</option><option value="transfers">Transfers</option><option value="kyc">KYC</option><option value="system">System announcements</option><option value="support">Support</option></Select>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unread} onChange={(e) => { setUnread(e.target.checked); setPage(1); }} />Unread only</label>
    </div>
    {loading ? <TableSkeleton /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.notifications.length ? <Card><EmptyState title="No notifications" /></Card> : (<>
      <Card className="divide-y divide-line">{data.notifications.map((n) => (
        <div key={n.id} className={`flex items-start gap-3 p-4 ${n.read ? "" : "bg-royal-50/50"}`}>
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-royal-600"}`} aria-label={n.read ? "Read" : "Unread"} />
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{n.title}</p><Badge tone="blue">{n.category}</Badge></div><p className="mt-0.5 text-sm text-slate-600">{n.message}</p><p className="mt-1 text-xs text-slate-400">{fmtDate(n.createdAt)}{n.link && <> · <Link href={n.link} className="font-medium text-royal-700 hover:underline">View</Link></>}</p></div>
          <div className="flex shrink-0 gap-1">{!n.read && <Button size="sm" variant="ghost" onClick={() => mark(n.id)}>Mark read</Button>}<Button size="icon" variant="ghost" aria-label="Delete notification" onClick={() => del(n.id)}><Trash2 className="h-4 w-4" /></Button></div>
        </div>))}</Card>
      <Pagination page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} /></>)}
  </>);
}
