import type { AllCounts, BacklogItem } from "@/lib/types";

/** The library's totals without `items`: overall and for each item's own media type. */
export function countsWithout(
  counts: AllCounts,
  items: Pick<BacklogItem, "media_type" | "status">[],
): AllCounts {
  const next = structuredClone(counts);
  for (const { media_type, status } of items) {
    for (const group of [next.all, next[media_type]]) {
      group[status] = Math.max(0, group[status] - 1);
      group.total = Math.max(0, group.total - 1);
    }
  }
  return next;
}
