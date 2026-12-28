/** Runs once when the server starts, before the first request is answered. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { loadTimezone } = await import("@/lib/load-timezone");
  await loadTimezone();
}
