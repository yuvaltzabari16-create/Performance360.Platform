import type { Dictionary } from "@/lib/i18n";

/**
 * Turns a database or sign-in error into a sentence a person can act on, in their language.
 * Raw messages (English, technical) are never shown; they are logged on the server instead.
 */
export function friendlyError(message: string | null | undefined, t: Dictionary): string {
  const m = (message ?? "").toLowerCase();
  const e = t.common.errors;
  if (m.startsWith("upload limit")) return t.files.errors.limit;
  if (/least one director|last_director/.test(m)) return t.team.lastDirector;
  if (/same.*password|different from the old/.test(m)) return e.samePassword;
  if (/password.*(at least|characters|length)/.test(m)) return t.auth.passwordRule;
  if (/weak|pwned|easy to guess/.test(m)) return e.weakPassword;
  if (/rate limit|too many|seconds/.test(m)) return e.tooMany;
  if (/jwt|session.*(missing|expired)|not authenticated|refresh token/.test(m)) return e.sessionExpired;
  if (/fetch failed|network|econn|timed? ?out/.test(m)) return e.network;
  if (/billing|subscription/.test(m)) return e.readOnly;
  if (/account_active|deactivated|paused/.test(m)) return e.paused;
  if (/not allowed|permission denied|row-level security|only (the|a|professionals|coaches)/.test(m)) return t.common.notAllowed;
  if (/duplicate key|already exists|unique constraint/.test(m)) return e.duplicate;
  if (/not found|does not exist|foreign key/.test(m)) return e.missing;
  if (/is required|null value|not-null|required$/.test(m)) return e.required;
  if (/check constraint|invalid|out of range|too long|malformed/.test(m)) return e.invalid;
  return t.common.error;
}

/** Same as friendlyError, and records the raw message in the server log for debugging. */
export function reportError(where: string, message: string | null | undefined, t: Dictionary): string {
  if (message) console.error(`[${where}] ${message}`);
  return friendlyError(message, t);
}
