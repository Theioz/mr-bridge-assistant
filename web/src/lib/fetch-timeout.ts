/** Long enough for a slow vendor API, short enough that a page or the nightly sync gives up. */
export const FETCH_TIMEOUT_MS = 15_000;

/**
 * `fetch` for anything outside the app. Without a signal, a server that accepts the connection and
 * never answers holds the request, or the whole nightly sync, for as long as it likes (#798). The
 * limit covers the body as well as the headers.
 */
export async function fetchWithTimeout(
  url: string | URL,
  init: RequestInit = {},
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    // The runtime's message does not say who failed to answer. Host only: some URLs carry keys.
    if ((e as Error)?.name === "TimeoutError") {
      throw new Error(`${new URL(url).host} did not answer within ${timeoutMs / 1000} s`, {
        cause: e,
      });
    }
    throw e;
  }
}
