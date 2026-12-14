/**
 * "Did this person sign in just now?" from the session token's `amr` claim
 * (Supabase lists each sign-in method with a Unix timestamp).
 * Used to let a fresh sign-in (for example a password-reset link) set a new password
 * without typing the old one; an older session must prove the current password.
 */
export const RECENT_SIGN_IN_SEC = 10 * 60;

type Amr = { method?: unknown; timestamp?: unknown };

export function amrFromAccessToken(token: string | undefined | null): Amr[] {
  if (!token) return [];
  const part = token.split(".")[1];
  if (!part) return [];
  try {
    const json = JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return Array.isArray(json?.amr) ? json.amr : [];
  } catch {
    return [];
  }
}

export function signedInRecently(amr: Amr[], nowSec = Math.floor(Date.now() / 1000), maxAgeSec = RECENT_SIGN_IN_SEC): boolean {
  return amr.some((a) => {
    // A token refresh is not a sign-in.
    if (a.method === "token_refresh" || typeof a.timestamp !== "number") return false;
    const age = nowSec - a.timestamp;
    return age >= -60 && age <= maxAgeSec;
  });
}
