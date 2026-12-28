/**
 * Tells "this person is signed out" apart from "the auth server could not be asked" (#843).
 *
 * `getUser()` returns a null user for both. Treating an outage as a sign-out sends someone with a
 * valid session to /login, so only a definite answer from the auth server counts as signed out:
 * a 4xx other than a timeout or a rate limit. No session at all is reported as a 400.
 */
export function authUnavailable(error: { status?: number } | null | undefined): boolean {
  if (!error) return false;
  const status = error.status ?? 0;
  const answered = status >= 400 && status < 500 && status !== 408 && status !== 429;
  return !answered;
}
