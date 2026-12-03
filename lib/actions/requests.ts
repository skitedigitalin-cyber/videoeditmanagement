"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { STATUS, deliverySchema, requestSchema, type ActionState, type Status } from "@/lib/requests";
import { z } from "zod";

export async function archiveRequest(_: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("admin");
  const id = z.uuid().safeParse(form.get("request_id"));
  if (!id.success) return { error: "Task unavailable." };
  const client = await createClient();
  const { error } = await client.rpc("archive_request", {
    p_id: id.data, p_restore: form.get("restore") === "true",
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not update the archive. Check the database migrations." };
  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard", "layout");
  return { ok: form.get("restore") === "true" ? "Task restored." : "Task archived." };
}

export async function deleteRequest(_: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = z.object({
    request_id: z.uuid(),
    number: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    confirmation: z.string(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.confirmation !== `SK-${String(parsed.data.number).padStart(4, "0")}`) {
    return { error: "Type the task number exactly to confirm deletion." };
  }
  const client = await createClient();
  const { error } = await client.rpc("delete_request", {
    p_id: parsed.data.request_id, p_number: parsed.data.number,
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not delete the task. Check that the latest database migration is applied." };
  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard", "layout");
  return { ok: "Task deleted." };
}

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

const workflowSchema = z.object({
  request_id: z.uuid(),
  current_status: z.string().refine((s) => Object.hasOwn(STATUS, s)),
  updated_at: z.iso.datetime({ offset: true }),
  intent: z.enum(["assign", "take", "start", "deliver", "approve", "revise", "cancel", "reopen"]),
  editor_id: z.uuid().optional(),
  current_editor_id: z.uuid().optional(),
  delivery_id: z.uuid().optional(),
  note: z.string().trim().max(4000).optional(),
});

export async function advanceRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin", "editor", "influencer");
  const result = workflowSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: "Check the request details and try again." };
  const { request_id, current_status, updated_at, intent, editor_id, current_editor_id, delivery_id, note } = result.data;
  const delivery = intent === "deliver" ? deliverySchema.safeParse(Object.fromEntries(form)) : null;
  if (delivery && !delivery.success) return { error: delivery.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("advance_request", {
    p_id: request_id,
    p_action: intent === "take" ? "assign" : intent,
    p_status: current_status as Status,
    p_editor: intent === "take" ? me.id : editor_id ?? null,
    p_version: delivery_id ?? null,
    p_link: delivery?.data.final_drive_link ?? null,
    p_note: delivery?.data.notes ?? note ?? null,
    p_unassigned_only: intent === "take",
    p_current_editor: current_editor_id ?? null,
    p_updated_at: updated_at,
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not update the request. Try again." };
  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard", "layout");
  return { ok: intent === "deliver" ? "Delivered. The creator can see the cut now." : "Request updated." };
}

export async function addComment(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireRole("admin", "editor", "influencer");
  const body = String(form.get("body") ?? "").trim();
  const requestId = String(form.get("request_id") ?? "");
  if (!body || body.length > 4000) return { error: "Enter a message of 1 to 4,000 characters." };
  if (!z.uuid().safeParse(requestId).success) return { error: "Request unavailable." };

  const supabase = await createClient();
  const { error } = await supabase.from("request_comments").insert({ request_id: requestId, author_id: me.id, body });
  if (error) return { error: error.message };

  revalidatePath(`/admin/requests/${requestId}`);
  revalidatePath(`/dashboard/requests/${requestId}`);
  return { ok: "Sent." };
}
