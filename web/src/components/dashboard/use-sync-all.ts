"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type SyncState = "idle" | "syncing" | "done" | "error";

const HEALTH_SOURCES = ["oura", "google-health"] as const;
type HealthSource = (typeof HEALTH_SOURCES)[number];
export function useSyncAll() {
  const router = useRouter();
  const [state, setState] = useState<SyncState>("idle");
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<HealthSource, string>>>({});

  async function run() {
    setState("syncing");
    setErrors({});
    try {
      const healthResults = await Promise.allSettled(
        HEALTH_SOURCES.map((src) => fetch(`/api/sync/${src}`, { method: "POST" })),
      );
      const newErrors: Partial<Record<HealthSource, string>> = {};

      for (let i = 0; i < HEALTH_SOURCES.length; i++) {
        const source = HEALTH_SOURCES[i];
        const result = healthResults[i];
        if (result.status === "rejected") {
          newErrors[source] = "Network error";
          continue;
        }
        if (!result.value.ok) {
          try {
            const body = await result.value.json();
            newErrors[source] = body.error ?? "Sync failed";
          } catch {
            newErrors[source] = "Sync failed";
          }
        }
      }

      const anyFailed = Object.keys(newErrors).length > 0;
      setErrors(newErrors);
      setState(anyFailed ? "error" : "done");
      if (!anyFailed) {
        setSyncedAt(new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }));
      }
      router.refresh();
    } catch {
      setState("error");
      setErrors({ oura: "Unexpected error" });
    }
  }

  return { run, state, syncedAt, errors };
}
