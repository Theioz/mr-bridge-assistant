import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for a page that is a title, a row of controls and a list. */
export function LoadingPage({ rows, className }: { rows: number; className?: string }) {
  return (
    <div className={`flex flex-col ${className ?? ""}`} style={{ gap: "var(--space-5)" }}>
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-9 w-full" />
      <div className="flex flex-col" style={{ gap: "var(--space-3)" }}>
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
