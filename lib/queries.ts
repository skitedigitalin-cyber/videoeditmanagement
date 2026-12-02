import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { RequestRow } from "@/components/request-ui";
import type { Status } from "@/lib/requests";

// All reads go through the user's own client, so RLS decides what comes back.
// Two FKs point at profiles, so embeds name the FK they follow.
const ROW = `id, number, title, status, deadline,
  influencer:profiles!video_requests_influencer_id_fkey(full_name),
  editor:profiles!video_requests_assigned_editor_id_fkey(full_name)`;

export const PAGE_SIZE = 25;

export type ListFilter = { status?: string; mine?: string; q?: string; page?: string };

// Chip values that aren't a single DB status.
const GROUPS: Record<string, Status[]> = {
  open: ["submitted", "assigned", "in_progress", "revision_requested"],
  unassigned: ["submitted"],
  editing: ["assigned", "in_progress", "revision_requested"],
  review: ["delivered"],
  done: ["completed"],
  cancelled: ["cancelled"],
};

export async function listRequests(f: ListFilter, me: { id: string }) {
  const supabase = await createClient();
  const page = Math.max(1, Number(f.page) || 1);

  let query = supabase
    .from("video_requests")
    .select(ROW, { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (f.status && GROUPS[f.status]) query = query.in("status", GROUPS[f.status]);
  if (f.mine) query = query.eq("assigned_editor_id", me.id);
  // shortcut: plain ILIKE scan on title; add a pg_trgm index if requests pass ~50k.
  if (f.q) query = query.ilike("title", `%${f.q.replace(/[%_]/g, "")}%`);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as unknown as RequestRow[], total: count ?? 0, page };
}

// Counts per chip, from one grouped query (RLS-scoped, so creators count only their own).
export async function chipCounts() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("request_counts");
  const by = Object.fromEntries((data ?? []).map((r: { status: Status; total: number }) => [r.status, Number(r.total)]));
  const sum = (ss: Status[]) => ss.reduce((n, s) => n + (by[s] ?? 0), 0);
  return Object.fromEntries(Object.entries(GROUPS).map(([k, ss]) => [k, sum(ss)])) as Record<keyof typeof GROUPS, number>;
}

export type RequestDetail = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  raw_drive_link: string;
  platform: string | null;
  aspect_ratio: string | null;
  target_duration: string | null;
  style_notes: string | null;
  reference_links: string | null;
  deadline: string | null;
  status: Status;
  created_at: string;
  assigned_editor_id: string | null;
  influencer: { full_name: string; email: string; phone: string | null } | null;
  editor: { full_name: string } | null;
  deliveries: { id: string; version: number; final_drive_link: string; notes: string | null; created_at: string; editor: { full_name: string } | null }[];
  comments: { id: string; body: string; created_at: string; author: { full_name: string; role: string } | null }[];
  history: { id: number; to_status: Status; changed_at: string; by: { full_name: string } | null }[];
};

// One round-trip for the whole request page. cache(): metadata + page share the same fetch.
export const getRequest = cache(async (id: string): Promise<RequestDetail> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from("video_requests")
    .select(`*,
      influencer:profiles!video_requests_influencer_id_fkey(full_name, email, phone),
      editor:profiles!video_requests_assigned_editor_id_fkey(full_name),
      deliveries(id, version, final_drive_link, notes, created_at, editor:profiles(full_name)),
      comments:request_comments(id, body, created_at, author:profiles(full_name, role)),
      history:status_history(id, to_status, changed_at, by:profiles(full_name))`)
    .eq("id", id)
    .order("version", { referencedTable: "deliveries", ascending: false })
    // Embeds are ordered by their alias, not the table name.
    .order("created_at", { referencedTable: "comments", ascending: true })
    .order("changed_at", { referencedTable: "history", ascending: true })
    .maybeSingle();

  // RLS returns nothing for someone else's request: same as "doesn't exist".
  if (!data) notFound();
  return data as unknown as RequestDetail;
});

// Dashboard KPI cards. Head-only counts (no rows sent back) run in parallel; editors only (RLS).
export async function adminKpis() {
  const supabase = await createClient();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);

  const [creators, videos, thisMonth, counts] = await Promise.all([
    count(supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "influencer").eq("is_active", true)),
    count(supabase.from("video_requests").select("id", { count: "exact", head: true }).neq("status", "cancelled")),
    count(supabase.from("video_requests").select("id", { count: "exact", head: true }).gte("created_at", monthStart)),
    chipCounts(),
  ]);
  return { creators, videos, thisMonth, unassigned: counts.unassigned, editing: counts.editing, delivered: counts.review + counts.done, review: counts.review };
}

export async function listEditors() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "admin")
    .eq("is_active", true)
    .order("full_name");
  return data ?? [];
}
