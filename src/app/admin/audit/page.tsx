"use client";
import { ListPage } from "@/components/admin/list-page";
import { Td } from "@/components/ui/table";
import { fmtDate } from "@/lib/client";

type L = { id: string; actor: string; actorRole?: string; action: string; targetType?: string; targetId?: string; details?: unknown; ip?: string; createdAt: string };
export default function Audit() {
  return <ListPage<L> title="Audit logs" description="Every important administrative action." endpoint="/api/admin/audit-logs" listKey="logs" searchKey="action" searchPlaceholder="Filter by action (e.g. wallet.status)"
    columns={["When", "Actor", "Action", "Target", "Details", "IP"]}
    renderRow={(l) => (<><Td className="whitespace-nowrap text-slate-500">{fmtDate(l.createdAt)}</Td><Td className="text-xs">{l.actor}<br /><span className="capitalize text-slate-500">{l.actorRole?.replace("_", " ")}</span></Td><Td className="font-mono text-xs">{l.action}</Td><Td className="break-all font-mono text-xs">{l.targetType}:{l.targetId}</Td><Td className="max-w-xs truncate font-mono text-[11px] text-slate-500" title={JSON.stringify(l.details)}>{l.details ? JSON.stringify(l.details) : ""}</Td><Td className="font-mono text-xs">{l.ip}</Td></>)} />;
}
