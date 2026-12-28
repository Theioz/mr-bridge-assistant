"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

/**
 * Run a server action that throws when its write fails, and keep the message to show (#823).
 *
 * `failure` is fixed text supplied by the caller: Next redacts server-action error messages in
 * production, so the thrown message is never worth showing. Resolves to whether it saved.
 */
export function useSave() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(
    (failure: string, action: () => Promise<unknown>): Promise<boolean> =>
      new Promise((resolve) => {
        setError(null);
        startTransition(async () => {
          try {
            await action();
          } catch (e) {
            unstable_rethrow(e); // redirect() arrives as a rejection
            setError(failure);
            resolve(false);
            return;
          }
          resolve(true);
        });
      }),
    [],
  );

  return { isPending, error, setError, save };
}

/**
 * A control that shows a new value at once and goes back to the last saved one if the write fails.
 *
 * Each save sends the whole value, so only the newest matters: an older failure is covered by the
 * save after it, and must not undo what the user has since picked.
 */
export function useOptimisticSave<T>(initial: T) {
  const [value, setValue] = useState(initial);
  const lastSaved = useRef(initial);
  const newest = useRef(0);
  const { isPending, error, setError, save: run } = useSave();

  async function save(next: T, failure: string, action: (value: T) => Promise<unknown>) {
    const id = ++newest.current;
    setValue(next);
    const ok = await run(failure, () => action(next));
    if (ok) {
      lastSaved.current = next;
      if (id === newest.current) setError(null);
    } else if (id === newest.current) {
      setValue(lastSaved.current);
    } else {
      setError(null);
    }
    return ok;
  }

  return { value, isPending, error, setError, save };
}
