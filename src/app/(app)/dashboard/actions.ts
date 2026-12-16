"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { done, fail, isUuid, uuid } from "@/lib/forms";

/**
 * One-tap follow-ups from "Today's calls". Both send an ordinary message through `send_message`, so the database
 * decides who the coach may write to, exactly as on the messages page. The text is fixed (from the coach's language)
 * so a tap can't send something half-typed.
 */
export async function sendDecisionNote(formData: FormData) {
  const { supabase, t } = await requireSection("messages");
  const td = t.dashboard.decisions;
  const to = uuid(formData, "to");
  const kind = formData.get("kind");
  const body = kind === "talk" ? td.talkText : kind === "lighter" ? td.lighterText : null;
  if (!to || !body) fail("/dashboard", t.common.error);
  const { error } = await supabase.rpc("send_message", { p_to: to, p_body: body });
  if (error) fail("/dashboard", error.message.includes("not allowed") ? t.messages.notAllowed : t.common.error);
  revalidatePath("/messages");
  done("/dashboard", td.sent);
}

/** Reminds everyone listed (athletes with no check-in today) in one go. Capped so a tap can't flood a big roster. */
export async function remindCheckIn(formData: FormData) {
  const { supabase, t } = await requireSection("messages");
  const td = t.dashboard.decisions;
  const ids = [...new Set(formData.getAll("to").filter((v): v is string => typeof v === "string" && isUuid(v)))].slice(0, 60);
  if (!ids.length) fail("/dashboard", t.common.error);
  let sent = 0;
  for (const id of ids) {
    const { error } = await supabase.rpc("send_message", { p_to: id, p_body: td.remindText });
    if (!error) sent++;
  }
  if (!sent) fail("/dashboard", t.messages.notAllowed);
  revalidatePath("/messages");
  done("/dashboard", td.reminded.replace("{n}", String(sent)));
}
