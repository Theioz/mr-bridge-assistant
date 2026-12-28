/** Profile rows as key -> value. A key stored with no value is left out, the same as one never set. */
export function profileMap(
  rows: { key: string; value: string | null }[] | null | undefined,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const { key, value } of rows ?? []) if (value !== null) map[key] = value;
  return map;
}
