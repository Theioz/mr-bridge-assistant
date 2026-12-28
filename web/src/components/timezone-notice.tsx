"use client";

import { useState, useSyncExternalStore } from "react";
import { InlineError } from "@/components/ui/inline-error";
import { useSave } from "@/components/ui/useSave";
import { hourNow, todayString, userTz } from "@/lib/timezone";

const DISMISSED_KEY = "mrb-timezone-dismissed";
const never = () => () => {};
const city = (tz: string) => tz.split("/").pop()!.replaceAll("_", " ");

const buttonStyle = {
  minHeight: 44,
  padding: "0 var(--space-4)",
  borderRadius: "var(--r-1)",
  fontSize: "var(--t-micro)",
  border: "1px solid var(--rule)",
} as const;

/** The device's zone, when its clock differs from the one the app is using and nobody said no. */
function differentZone(): string {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const app = userTz();
  if (!device || (hourNow(device) === hourNow(app) && todayString(device) === todayString(app)))
    return "";
  return localStorage.getItem(DISMISSED_KEY) === `${device}|${app}` ? "" : device;
}

/** Offers to move the app to the time zone this device is in (#805). */
export default function TimezoneNotice({
  saveAction,
}: {
  saveAction: (tz: string) => Promise<void>;
}) {
  const device = useSyncExternalStore(never, differentZone, () => "");
  const [dismissed, setDismissed] = useState(false);
  const { isPending, error, save } = useSave();
  if (!device || dismissed) return null;

  const app = userTz();
  return (
    <div
      role="status"
      className="flex items-center flex-wrap"
      style={{
        gap: "var(--space-3)",
        marginBottom: "var(--space-5)",
        paddingBottom: "var(--space-3)",
        borderBottom: "1px solid var(--rule-soft)",
        fontSize: "var(--t-micro)",
        color: "var(--color-text-muted)",
      }}
    >
      <span style={{ flex: "1 1 240px" }}>
        This device is on {city(device)} time. Mr. Bridge is still using {city(app)} time for
        today&apos;s date and reminders.
      </span>
      <button
        type="button"
        disabled={isPending}
        style={{
          ...buttonStyle,
          fontWeight: 500,
          border: "1px solid var(--accent)",
          background: "var(--accent)",
          color: "var(--color-text-on-cta)",
        }}
        onClick={async () => {
          // Every date on screen came from the old zone, so start the page again.
          if (await save("Couldn't change the time zone — try again.", () => saveAction(device)))
            window.location.reload();
        }}
      >
        {isPending ? "Changing…" : `Use ${city(device)} time`}
      </button>
      <button
        type="button"
        style={{ ...buttonStyle, background: "transparent", color: "var(--color-text)" }}
        onClick={() => {
          localStorage.setItem(DISMISSED_KEY, `${device}|${app}`);
          setDismissed(true);
        }}
      >
        Not now
      </button>
      <InlineError message={error} />
    </div>
  );
}
