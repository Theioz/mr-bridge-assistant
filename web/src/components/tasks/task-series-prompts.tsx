"use client";

import { PanelButton, PanelX, panelStyle } from "./row-panel";

const promptText = { fontSize: "var(--t-micro)", color: "var(--color-text-muted)" } as const;

/** Stop repeating, in two steps (#468): the menu item only asks, this row commits. */
export function StopSeriesPrompt({
  disabled,
  onStop,
  onCancel,
}: {
  disabled: boolean;
  onStop: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Stop repeating this task"
      className="flex items-center flex-wrap"
      style={panelStyle}
    >
      <span style={promptText}>
        Stop repeating? Completed history is kept; future occurrences are removed.
      </span>
      <PanelButton look="danger" onClick={onStop} disabled={disabled}>
        Stop repeating
      </PanelButton>
      <PanelX title="Cancel" label="Cancel stop repeating" onClick={onCancel} />
    </div>
  );
}

/** Edit scope: this occurrence, or the whole series? (#468) */
export function EditScopePrompt({
  onOccurrence,
  onSeries,
  onCancel,
}: {
  onOccurrence: () => void;
  onSeries: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Apply this change to"
      className="flex items-center flex-wrap"
      style={panelStyle}
    >
      <span style={promptText}>Apply to</span>
      <PanelButton
        look="plain"
        onClick={onOccurrence}
        title="Splits this one out of the series — future occurrences are unaffected"
      >
        This occurrence
      </PanelButton>
      <PanelButton
        look="primary"
        onClick={onSeries}
        title="Changes the rule — future unfinished occurrences are regenerated"
      >
        The whole series
      </PanelButton>
      <PanelX title="Cancel" onClick={onCancel} />
    </div>
  );
}
