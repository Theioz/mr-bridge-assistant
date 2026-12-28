/** What every tasks server action returns: a soft failure, not a throw. */
export type ActionResult = { error?: string; warning?: string } | void | undefined;

/**
 * Await a server action and surface its outcome into a row-level error slot.
 *
 * The bug this exists to kill (#687): every mutation here used to be `await someAction(...)`
 * with the return value dropped. The actions signal failure by RETURNING `{ error }` rather than
 * throwing, so nothing rejected, `useTransition` resolved normally, `isPending` flipped back, and
 * the row un-greyed looking exactly as it had. The UI reported success by omission and the write
 * was gone. Reloading was the only way to find out.
 *
 * Returns true on success so callers can chain — the edit-scope handlers must not apply an edit
 * after a failed detach.
 */
export async function runAction(
  fn: () => Promise<ActionResult>,
  setError: (msg: string | null) => void,
): Promise<boolean> {
  try {
    const res = await fn();
    if (res && res.error) {
      setError(res.error);
      return false;
    }
    // A successful mutation clears whatever failure was showing on this row, and surfaces a
    // partial-success warning (e.g. saved but the calendar didn't sync) in the same slot.
    setError(res?.warning ?? null);
    return true;
  } catch (e) {
    // A server action can also reject outright — a dropped connection, an RSC transport error.
    // That path produced an unhandled rejection and the same silent grey-then-nothing.
    setError(e instanceof Error ? e.message : "Something went wrong — the change was not saved.");
    return false;
  }
}

/** Shared style for the row-level error line. */
export const rowErrorStyle = {
  fontSize: "var(--t-micro)",
  color: "var(--color-danger)",
  paddingLeft: 56,
  paddingBottom: "var(--space-2)",
} as const;
