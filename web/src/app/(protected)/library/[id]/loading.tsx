import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col max-w-2xl" style={{ gap: "var(--space-5)" }}>
      <Skeleton className="h-4 w-20" />
      <div className="flex" style={{ gap: "var(--space-4)" }}>
        <Skeleton style={{ width: 120, height: 180, flexShrink: 0 }} />
        <div className="flex flex-1 flex-col" style={{ gap: "var(--space-3)" }}>
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
