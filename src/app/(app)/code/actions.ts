"use server";

import { revalidatePath } from "next/cache";
import { requireProfessional } from "@/lib/auth";
import { done, fail } from "@/lib/forms";
import { reportError } from "@/lib/errors";

export async function regenerateCode() {
  const { supabase, t } = await requireProfessional();
  const { error } = await supabase.rpc("regenerate_coach_code");
  if (error) fail("/code", reportError("(app)/code", error.message, t));
  revalidatePath("/code");
  done("/code", t.common.saved);
}

export async function revokeCode() {
  const { supabase, t } = await requireProfessional();
  const { error } = await supabase.rpc("revoke_coach_code");
  if (error) fail("/code", reportError("(app)/code", error.message, t));
  revalidatePath("/code");
  done("/code", t.common.saved);
}
