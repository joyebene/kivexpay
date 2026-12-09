import { AlertCircle, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) { return <div className={`skeleton ${className}`} />; }
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return <div className="space-y-3 p-4">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>;
}
export function EmptyState({ title, message, action }: { title: string; message?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="rounded-full bg-muted p-3"><Inbox className="h-6 w-6 text-slate-400" /></div>
      <p className="font-medium">{title}</p>
      {message && <p className="max-w-sm text-sm text-slate-500">{message}</p>}
      {action}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <AlertCircle className="h-7 w-7 text-red-500" />
      <p className="text-sm text-slate-600">{message}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>{description && <p className="mt-1 text-sm text-slate-500">{description}</p>}</div>
      {actions}
    </div>
  );
}
