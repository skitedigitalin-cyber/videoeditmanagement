"use server";

import { randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth";
import type { ActionState } from "@/lib/requests";

// These actions use the service-role key, which skips all database security.
// So every one of them MUST start with requireRole("admin").

// Readable temporary password, e.g. "kq4m-8zrt-w2pa". Shown to the editor once, then forced to change.
function tempPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const s = Array.from({ length: 16 }, () => chars[randomInt(chars.length)]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12)}`;
}

const accountSchema = z.object({
  full_name: z.string().trim().min(1, "Name is required").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().trim().max(20),
  role: z.enum(["editor", "influencer"]),
});

export async function createUser(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const parsed = accountSchema.extend({
    password: z.string().min(10, "Use at least 10 characters for the password.").max(128),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { full_name, email, phone, role } = parsed.data;

  const password = parsed.data.password;
  // The DB trigger creates the profile from this metadata. Role goes in app_metadata,
  // which users can't edit themselves.
  const { error } = await createAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, phone },
    app_metadata: { role, studio_created_by: me.id },
  });
  if (error) {
    return { error: accountError(error.code, "Could not create the account. Try again.") };
  }

  revalidatePath("/admin/users");
  return { ok: `${full_name} can now log in with ${email} and the password you entered. They must change it on first login.` };
}

export async function removeUser(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const userId = z.uuid().safeParse(form.get("user_id"));
  if (!userId.success || userId.data === me.id) return { error: "Choose an editor or creator account." };
  const client = createAdminClient();
  const { data: target, error: lookupError } = await client.from("profiles")
    .select("role, email").eq("id", userId.data).single();
  if (lookupError || !target || target.role === "admin") return { error: "Choose an editor or creator account." };
  if (form.get("confirm_email") !== target.email) return { error: "Type the account email to confirm removal." };
  // Foreign keys reject deletion when the account owns requests or appears in history.
  const { error } = await client.auth.admin.deleteUser(userId.data);
  if (error) return { error: "Could not remove this account. Accounts linked to requests or history must be switched off instead." };
  revalidatePath("/admin", "layout");
  return { ok: "Account removed." };
}

function accountError(code: string | undefined, fallback: string) {
  return code === "email_exists" || code === "user_already_exists" ? "Someone already uses that email." : fallback;
}

function change(actor: string, operation: "edit" | "active" | "reset") {
  return { id: randomUUID(), actor, operation };
}

export async function editUser(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const userId = z.uuid().safeParse(form.get("user_id"));
  const parsed = accountSchema.safeParse(Object.fromEntries(form));
  if (!userId.success || !parsed.success) return { error: "Check the account details and try again." };
  const { full_name, email, phone, role } = parsed.data;
  const client = createAdminClient();
  const { data: target, error: lookupError } = await client.from("profiles")
    .select("role, email").eq("id", userId.data).single();
  if (lookupError || !target || target.role === "admin") return { error: "Choose an editor or creator account." };
  const emailChanged = target.email !== email;
  const { error } = await client.auth.admin.updateUserById(userId.data, {
    ...(emailChanged ? { email, email_confirm: true } : {}),
    app_metadata: {
      role,
      studio_change: { ...change(me.id, "edit"), name: full_name, phone, email_changed: emailChanged },
    },
  });
  if (error) return {
    error: accountError(error.code, "Could not save these details. Reassign any open work before changing an editor to a creator."),
  };
  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard", "layout");
  return { ok: "Details saved." };
}

export async function resetPassword(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const userId = z.uuid().safeParse(form.get("user_id"));
  if (!userId.success || userId.data === me.id) return { error: "Choose another account." };
  const password = tempPassword();
  const admin = createAdminClient();

  const { error } = await admin.auth.admin.updateUserById(userId.data, {
    password, app_metadata: { studio_change: change(me.id, "reset") },
  });
  if (error) return { error: "Could not reset the password. Try again." };
  revalidatePath("/admin/users");
  return { ok: `New temporary password: ${password}` };
}

export async function setActive(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const userId = z.uuid().safeParse(form.get("user_id"));
  if (!userId.success) return { error: "Choose an account." };
  const active = form.get("active") === "true";
  if (userId.data === me.id) return { error: "You can't switch off your own account." };

  const admin = createAdminClient();
  // Ban blocks new logins at the auth layer; is_active hides them from assignment lists.
  const { error } = await admin.auth.admin.updateUserById(userId.data, {
    ban_duration: active ? "none" : "876000h",
    app_metadata: { studio_change: { ...change(me.id, "active"), active } },
  });
  if (error) return { error: "Could not change access. Keep at least one active admin." };

  revalidatePath("/admin/users");
  return { ok: active ? "Account switched on." : "Account switched off." };
}
