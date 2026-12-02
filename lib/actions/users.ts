"use server";

import { randomBytes } from "node:crypto";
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
  const bytes = randomBytes(12);
  const s = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

const newUserSchema = z.object({
  full_name: z.string().trim().min(1, "Name is required").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().trim().max(20),
  role: z.enum(["admin", "influencer"]),
});

export async function createUser(_: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = newUserSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { full_name, email, phone, role } = parsed.data;

  const password = tempPassword();
  // The DB trigger creates the profile from this metadata. Role goes in app_metadata,
  // which users can't edit themselves.
  const { error } = await createAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, phone },
    app_metadata: { role },
  });
  if (error) {
    return { error: error.message.includes("already") ? "Someone already uses that email." : error.message };
  }

  revalidatePath("/admin/users");
  return { ok: `${full_name} can now log in with ${email} and temporary password: ${password}` };
}

export async function resetPassword(_: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("admin");
  const userId = String(form.get("user_id"));
  const password = tempPassword();
  const admin = createAdminClient();

  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) return { error: error.message };
  await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
  return { ok: `New temporary password: ${password}` };
}

export async function setActive(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const userId = String(form.get("user_id"));
  const active = form.get("active") === "true";
  if (userId === me.id) return { error: "You can't switch off your own account." };

  const admin = createAdminClient();
  // Ban blocks new logins at the auth layer; is_active hides them from assignment lists.
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
  if (error) return { error: error.message };
  await admin.from("profiles").update({ is_active: active }).eq("id", userId);

  revalidatePath("/admin/users");
  return { ok: active ? "Account switched on." : "Account switched off." };
}
