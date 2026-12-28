"use client";

import { useSearchParams } from "next/navigation";

/**
 * A page's open tab, kept in the address as `?tab=` so notifications and shortcuts can link to it
 * (#804). The first tab is the default and leaves the address clean. An unknown value opens it.
 *
 * Switching replaces the history entry rather than adding one, so Back still leaves the page, and
 * it does not go to the server: Next.js keeps useSearchParams in step with history.replaceState.
 */
export function useTabParam<T extends string>(
  tabs: readonly { id: T }[],
): [tab: T, setTab: (tab: T) => void] {
  const value = useSearchParams().get("tab");
  const tab = tabs.find((t) => t.id === value)?.id ?? tabs[0].id;

  function setTab(next: T) {
    const url = new URL(window.location.href);
    if (next === tabs[0].id) url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  return [tab, setTab];
}
