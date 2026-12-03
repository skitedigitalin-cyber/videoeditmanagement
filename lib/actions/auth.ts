"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile, homeFor } from "@/lib/auth";
import type { ActionState } from "@/lib/requests";

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  // Same message for wrong email and wrong password, so nobody can probe which emails exist.
  if (error) return { error: "Could not log in. Check your credentials or contact an admin." };

  const profile = await getProfile();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { error: "This account is switched off. Contact an admin." };
  }
  redirect(profile.must_change_password ? "/change-password" : homeFor(profile.role));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 10) return { error: "Use at least 10 characters." };
  if (password !== form.get("confirm")) return { error: "The two passwords don't match." };

  const profile = await getProfile();
  if (!profile?.is_active) redirect("/login");

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };

  redirect(homeFor(profile.role));
}
