"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X, MapPin, Calendar, Clock } from "lucide-react";
import type { CalendarRangeEvent } from "@/lib/calendar-types";

interface EventDetailDialogProps {
  event: CalendarRangeEvent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatDateTime(event: CalendarRangeEvent): string {
  if (event.allDay) {
    return new Date(event.start + "T12:00:00").toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }
  const start = new Date(event.start);
  const end = new Date(event.end);
  const datePart = start.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const startTime = start.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const endTime = end.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${datePart} · ${startTime} – ${endTime}`;
}

const TYPE_LABEL: Record<string, string> = {
  primary: "Primary",
  birthday: "Birthday",
  holiday: "Holiday",
  other: "Other",
};

export default function EventDetailDialog({ event, open, onOpenChange }: EventDetailDialogProps) {
  if (!event) return null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          style={{
            position: "fixed",
            inset: 0,
            background: "var(--overlay-scrim)",
            zIndex: 100,
          }}
        />
        <Dialog.Content
          style={{
            position: "fixed",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 101,
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--r-2)",
            width: "min(400px, 92vw)",
            boxSizing: "border-box",
            overflow: "hidden",
          }}
          aria-describedby={undefined}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              padding: "var(--space-4) var(--space-4) var(--space-3)",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <Dialog.Title
              style={{
                color: "var(--color-text)",
                fontSize: "var(--t-meta)",
                fontWeight: 600,
                flex: 1,
                paddingRight: "var(--space-3)",
                lineHeight: 1.4,
              }}
            >
              {event.title}
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              style={{
                background: "transparent",
                border: "none",
                color: "var(--color-text-muted)",
                cursor: "pointer",
                padding: 4,
                borderRadius: 4,
                display: "flex",
                flexShrink: 0,
              }}
            >
              <X size={16} />
            </Dialog.Close>
          </div>

          {/* Body */}
          <div
            style={{
              padding: "var(--space-4)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)",
            }}
          >
            {/* Date/time */}
            <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-2)" }}>
              {event.allDay ? (
                <Calendar
                  size={14}
                  style={{ color: "var(--color-text-faint)", marginTop: 2, flexShrink: 0 }}
                />
              ) : (
                <Clock
                  size={14}
                  style={{ color: "var(--color-text-faint)", marginTop: 2, flexShrink: 0 }}
                />
              )}
              <span style={{ fontSize: "var(--t-meta)", color: "var(--color-text-muted)" }}>
                {formatDateTime(event)}
              </span>
            </div>

            {/* Location */}
            {event.location && (
              <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-2)" }}>
                <MapPin
                  size={14}
                  style={{ color: "var(--color-text-faint)", marginTop: 2, flexShrink: 0 }}
                />
                <span style={{ fontSize: "var(--t-meta)", color: "var(--color-text-muted)" }}>
                  {event.location}
                </span>
              </div>
            )}

            {/* Calendar label */}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "var(--space-1)",
                fontSize: "var(--t-micro)",
                color: "var(--color-text-faint)",
              }}
            >
              <span>{event.calendarName}</span>
              {event.calendarType !== "primary" && (
                <>
                  <span>·</span>
                  <span>{TYPE_LABEL[event.calendarType] ?? event.calendarType}</span>
                </>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
