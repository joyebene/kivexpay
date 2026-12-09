import { cn } from "@/lib/utils/cn";

const tones: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  blue: "bg-royal-50 text-royal-700 ring-royal-600/20",
  gray: "bg-slate-100 text-slate-700 ring-slate-500/20",
};
const map: Record<string, string> = {
  successful: "green", verified: "green", active: "green", resolved: "green", processed: "green", reconciled: "green", completed: "green",
  failed: "red", rejected: "red", suspended: "red", mismatch: "red", urgent: "red", reversed: "red", closed: "gray",
  pending: "amber", processing: "amber", initiated: "amber", under_review: "amber", requires_info: "amber", restricted: "amber", open: "amber", waiting_for_customer: "amber", high: "amber", unreconciled: "gray",
  in_progress: "blue", refunded: "blue", medium: "blue", low: "gray", cancelled: "gray", not_started: "gray",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset", tones[map[status] ?? "gray"])}>{status.replace(/_/g, " ")}</span>;
}
export const Badge = ({ children, tone = "gray" }: { children: React.ReactNode; tone?: keyof typeof tones }) => <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone])}>{children}</span>;
