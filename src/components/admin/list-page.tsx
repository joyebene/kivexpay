"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/states";
import { Pagination } from "@/components/shared/pagination";
import { Table, TableWrap, Th } from "@/components/ui/table";
import { useApi } from "@/hooks/use-api";

export type Filter = { key: string; label: string; options: [string, string][] };

/** Generic searchable, filterable, paginated admin table. */
export function ListPage<T extends { id: string }>({ title, description, endpoint, listKey, columns, filters = [], searchKey = "q", searchPlaceholder = "Search", renderRow, actions, refreshToken }: {
  title: string; description?: string; endpoint: string; listKey: string; columns: string[]; filters?: Filter[]; searchKey?: string | null; searchPlaceholder?: string;
  renderRow: (row: T, reload: () => void) => React.ReactNode; actions?: React.ReactNode; refreshToken?: number;
}) {
  const [q, setQ] = useState(""); const [dq, setDq] = useState(""); const [page, setPage] = useState(1); const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 350); return () => clearTimeout(t); }, [q]);
  const p = new URLSearchParams({ page: String(page), pageSize: "20" });
  if (searchKey && dq) p.set(searchKey, dq);
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  const { data, loading, error, reload } = useApi<Record<string, unknown> & { total: number; pageSize: number }>(`${endpoint}?${p}&_=${refreshToken ?? 0}`);
  const rows = (data?.[listKey] as T[] | undefined) ?? [];
  return (<>
    <PageHeader title={title} description={description} actions={actions} />
    <Card className="mb-4 flex flex-wrap gap-3 p-4">
      {searchKey && <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" placeholder={searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></div>}
      {filters.map((fl) => <Select key={fl.key} className="w-44" aria-label={fl.label} value={f[fl.key] ?? ""} onChange={(e) => { setF({ ...f, [fl.key]: e.target.value }); setPage(1); }}><option value="">{fl.label}: all</option>{fl.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>)}
    </Card>
    {loading && !data ? <TableSkeleton /> : error ? <ErrorState message={error} onRetry={reload} /> : !rows.length ? <Card><EmptyState title="Nothing found" message="Adjust your search or filters." /></Card> : (<>
      <TableWrap><Table><thead><tr>{columns.map((c) => <Th key={c}>{c}</Th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.id} className="hover:bg-muted/40">{renderRow(r, reload)}</tr>)}</tbody></Table></TableWrap>
      <Pagination page={page} pageSize={data!.pageSize} total={data!.total} onPage={setPage} /></>)}
  </>);
}
