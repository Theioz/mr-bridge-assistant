export type SharedStore<T> = Map<string, { value: Promise<T>; expires: number }>;

/**
 * Run `load` once per key and let every caller within `ttlMs` share it, including callers that
 * arrive while it is still running. A failure is not kept, so the next caller tries again.
 */
export function sharedFor<T>(
  store: SharedStore<T>,
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  now: number = Date.now(),
): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.value;

  for (const [k, entry] of store) if (entry.expires <= now) store.delete(k);
  const entry = { value: load(), expires: now + ttlMs };
  store.set(key, entry);
  entry.value.catch(() => {
    if (store.get(key) === entry) store.delete(key);
  });
  return entry.value;
}
