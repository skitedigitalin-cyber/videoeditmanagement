"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile, requireRole } from "@/lib/auth";
import { STATUS, deliverySchema, requestSchema, type ActionState, type Status } from "@/lib/requests";

// All of these run as the logged-in user, so Row Level Security + the DB triggers are the
// real gatekeepers. The checks here just give friendlier errors before the DB says no.

export async function createRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("influencer");
  const parsed = requestSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("video_requests")
    .insert({ ...parsed.data, influencer_id: me.id })
    .select("id")
    .single();
  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  redirect(`/dashboard/requests/${data.id}`);
}

async function updateStatus(requestId: string, status: Status): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.from("video_requests").update({ status }).eq("id", requestId);
  if (error) return { error: error.message };
}

// Used by both roles. Who may make which move is decided by the DB trigger, not here.
export async function setStatus(_: ActionState, form: FormData): Promise<ActionState> {
  const status = String(form.get("status")) as Status;
  if (!Object.hasOwn(STATUS, status)) return { error: "Unknown status." };
  const res = await updateStatus(String(form.get("request_id")), status);
  if (res?.error) return res;
  revalidatePath("/", "layout");
  return { ok: "Updated." };
}

export async function assignEditor(_: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("admin");
  const supabase = await createClient();
  const { error } = await supabase
    .from("video_requests")
    .update({ assigned_editor_id: String(form.get("editor_id") ?? "") || null })
    .eq("id", String(form.get("request_id")));
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function addDelivery(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const parsed = deliverySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  // version is set by the DB trigger (0 is a placeholder), which also flips the request to "delivered".
  const { error } = await supabase.from("deliveries").insert({ ...parsed.data, editor_id: me.id, version: 0 });
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { ok: "Delivered. The creator can see the link now." };
}

export async function addComment(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await getProfile();
  if (!me) redirect("/login");
  const body = String(form.get("body") ?? "").trim();
  const requestId = String(form.get("request_id") ?? "");
  if (!body) return { error: "Write something first." };

  const supabase = await createClient();
  const { error } = await supabase.from("request_comments").insert({ request_id: requestId, author_id: me.id, body });
  if (error) return { error: error.message };

  // A creator asking for changes on a delivered video: post the note and reopen it in one step.
  if (form.get("intent") === "revision") {
    const res = await updateStatus(requestId, "revision_requested");
    if (res?.error) return res;
  }
  revalidatePath("/", "layout");
  return { ok: "Sent." };
}
