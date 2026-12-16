"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { done, fail, isUuid, uuid } from "@/lib/forms";
import { todayIso } from "@/lib/today";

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
  const body = kind === "talk" ? td.talkText : null;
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

/**
 * "Make today lighter": records a lighter day for this athlete (the planned session is shared, so it is never edited;
 * the athlete's view of today's sessions is scaled instead) and, when the athlete has an account, tells them.
 * The database decides who may do this (staff who work with the athlete).
 */
export async function lightenToday(formData: FormData) {
  const { supabase, t, user } = await requireSection("athletes");
  const td = t.dashboard.decisions;
  const athleteId = uuid(formData, "athlete");
  const back = formData.get("back") === "athlete" && athleteId ? `/athletes/${athleteId}` : "/dashboard";
  if (!athleteId) fail(back, t.common.error);
  const { data: athlete } = await supabase.from("athletes").select("full_name, user_id").eq("id", athleteId).maybeSingle();
  if (!athlete) fail(back, t.common.error);
  const { error } = await supabase.from("day_adjustments").upsert({ athlete_id: athleteId, day: todayIso(), kind: "lighter", created_by: user.id }, { onConflict: "athlete_id,day" });
  if (error) fail(back, t.common.error);
  // The adjustment stands even if the message can't be sent; the athlete sees it on today's workout either way.
  if (athlete.user_id) await supabase.rpc("send_message", { p_to: athlete.user_id, p_body: td.lightenedMsg });
  revalidatePath("/dashboard");
  revalidatePath(`/athletes/${athleteId}`);
  done(back, td.lightenedOk.replace("{name}", athlete.full_name));
}

export async function undoLightenToday(formData: FormData) {
  const { supabase, t } = await requireSection("athletes");
  const athleteId = uuid(formData, "athlete");
  const back = formData.get("back") === "athlete" && athleteId ? `/athletes/${athleteId}` : "/dashboard";
  if (!athleteId) fail(back, t.common.error);
  const { error } = await supabase.from("day_adjustments").delete().eq("athlete_id", athleteId).eq("day", todayIso());
  if (error) fail(back, t.common.error);
  revalidatePath("/dashboard");
  revalidatePath(`/athletes/${athleteId}`);
  done(back, t.dashboard.decisions.undone);
}
