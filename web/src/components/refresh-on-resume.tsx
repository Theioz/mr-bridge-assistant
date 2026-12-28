"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { todayString } from "@/lib/timezone";

const HIDDEN_FOR_MS = 30_000;
const DAY_CHECK_MS = 60_000;

/**
 * Reloads the current page's server data when the app comes back after 30 s or more in the
 * background, or when the date changes while it is open (#793). `router.refresh()` also drops the
 * client router cache, so other pages are fetched fresh; form state in client components is kept.
 */
export default function RefreshOnResume({ timeZone }: { timeZone: string }) {
  const router = useRouter();

  useEffect(() => {
    let day = todayString(timeZone);
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : null;

    const check = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt ??= Date.now();
        return;
      }
      const wasAway = hiddenAt !== null && Date.now() - hiddenAt >= HIDDEN_FOR_MS;
      hiddenAt = null;
      const today = todayString(timeZone);
      if (!wasAway && today === day) return;
      day = today;
      router.refresh();
    };

    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, DAY_CHECK_MS);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, [router, timeZone]);

  return null;
}
