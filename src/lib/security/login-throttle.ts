import { adminClient } from "@/lib/supabase/admin";

/**
 * Sign-in attempt limit kept in the database (migration 20261214110000_login_throttle), so it holds across
 * server instances. Uses the server-only service-role client; never runs in the browser.
 * Fails open: if the key or the database function is missing, sign-in works as before.
 */
export async function loginAllowed(email: string, ip: string): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return true;
  const { data, error } = await admin.rpc("login_allowed", { p_email: email, p_ip: ip });
  return error ? true : data !== false;
}

export async function recordLogin(email: string, ip: string, ok: boolean): Promise<void> {
  const admin = adminClient();
  if (!admin) return;
  await admin.rpc(ok ? "login_succeeded" : "login_failed", { p_email: email, p_ip: ip });
}
