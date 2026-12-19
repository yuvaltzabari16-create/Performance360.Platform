import { botGuardSecret } from "./bot-guard";

/**
 * Signed flash messages.
 *
 * Pages show `?error=` and `?ok=` text in the app's own message box, so without a check anyone could send a
 * real link to this site carrying their own text ("Your account is locked, call …"). The server signs each
 * message it puts in a link (`fs`, see flash-server.ts), and the middleware drops a message whose signature
 * is missing or wrong. This file is edge-safe (Web Crypto only) because the middleware imports it.
 */

export const FLASH_SIG = "fs";

function realSecret(env: Record<string, string | undefined> = process.env): string | null {
  return env.BOT_GUARD_SECRET || env.SUPABASE_SERVICE_ROLE_KEY ? botGuardSecret(env) : null;
}
export const FLASH_KEYS = ["error", "ok"] as const;

/** The signed text: both message slots, so a valid "ok" can't be reused with a forged "error". */
export const flashPayload = (params: URLSearchParams) => FLASH_KEYS.map((k) => `${k}=${params.get(k) ?? ""}`).join("\n");
export const flashKeyMaterial = (secret: string) => `flash:${secret}`;
/** First 16 bytes of the MAC, base64url. */
export function encodeMac(mac: Uint8Array): string {
  let s = "";
  for (const b of mac.subarray(0, 16)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function webSign(params: URLSearchParams, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(flashKeyMaterial(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return encodeMac(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(flashPayload(params)))));
}

/**
 * For the middleware: null when the URL is fine (no message, or a correctly signed one);
 * otherwise the same URL with the message removed.
 */
export async function unsignedFlash(url: URL, secret: string | null = realSecret()): Promise<URL | null> {
  // Without a real server secret here, skip the check rather than risk dropping genuine messages
  // (the server would be signing with a key this runtime can't see).
  if (!secret) return null;
  const p = url.searchParams;
  if (!FLASH_KEYS.some((k) => p.has(k))) return null;
  const given = p.get(FLASH_SIG);
  if (given && given === (await webSign(p, secret))) return null;
  const clean = new URL(url);
  for (const k of [...FLASH_KEYS, FLASH_SIG]) clean.searchParams.delete(k);
  return clean;
}
