import { createHmac } from "node:crypto";
import { botGuardSecret } from "./bot-guard";
import { FLASH_KEYS, FLASH_SIG, encodeMac, flashKeyMaterial, flashPayload } from "./flash";

/**
 * Adds a signed message to a same-site path: flashPath("/team", "ok", "Saved") → "/team?ok=Saved&fs=…".
 * Synchronous (node crypto) so redirect helpers like fail() stay synchronous. Server only.
 */
export function flashPath(path: string, kind: "error" | "ok", message: string, secret = botGuardSecret()): string {
  const [base, hash = ""] = path.split("#");
  const q = base.indexOf("?");
  const pathname = q < 0 ? base : base.slice(0, q);
  const params = new URLSearchParams(q < 0 ? "" : base.slice(q + 1));
  for (const k of [...FLASH_KEYS, FLASH_SIG]) params.delete(k);
  params.set(kind, message);
  const mac = createHmac("sha256", flashKeyMaterial(secret)).update(flashPayload(params)).digest();
  params.set(FLASH_SIG, encodeMac(new Uint8Array(mac)));
  return `${pathname}?${params.toString()}${hash ? `#${hash}` : ""}`;
}
