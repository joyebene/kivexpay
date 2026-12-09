"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { apiFetch, fmtDate } from "@/lib/client";

type N = { id: string; title: string; message: string; read: boolean; createdAt: string; link?: string };

export function NotificationBell() {
  const { data, reload } = useApi<{ notifications: N[]; unread: number }>("/api/notifications?pageSize=6");
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setInterval(reload, 60000); return () => clearInterval(t); }, [reload]);
  async function markAll() { await apiFetch("/api/notifications/read-all", { method: "PATCH" }); reload(); }
  const unread = data?.unread ?? 0;
  return (
    <div className="relative">
      <button onClick={() => { setOpen((o) => !o); if (!open) reload(); }} className="relative rounded-full p-2 hover:bg-muted" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><p className="text-sm font-semibold">Notifications</p>{unread > 0 && <button onClick={markAll} className="text-xs font-medium text-royal-700 hover:underline">Mark all read</button>}</div>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto">
            {(data?.notifications ?? []).map((n) => (
              <li key={n.id}><Link href={n.link ?? "/dashboard/notifications"} onClick={() => { setOpen(false); void apiFetch(`/api/notifications/${n.id}/read`, { method: "PATCH" }).then(reload); }} className={`block px-4 py-3 hover:bg-muted ${n.read ? "" : "bg-royal-50/60"}`}>
                <p className="text-sm font-medium">{n.title}</p><p className="line-clamp-2 text-xs text-slate-500">{n.message}</p><p className="mt-1 text-[11px] text-slate-400">{fmtDate(n.createdAt)}</p></Link></li>
            ))}
            {data && data.notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">You're all caught up.</li>}
          </ul>
          <Link href="/dashboard/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-2.5 text-center text-sm font-medium text-royal-700 hover:bg-muted">View all</Link>
        </div>
      )}
    </div>
  );
}
