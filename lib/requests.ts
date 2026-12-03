import { z } from "zod";

// Single source of truth for statuses: DB enum value → label shown in the UI.
export const STATUS = {
  submitted: "Submitted",
  assigned: "Assigned",
  in_progress: "Editing",
  delivered: "Delivered",
  revision_requested: "Revision",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;
export type Status = keyof typeof STATUS;

// Order of the progress strip on the request page.
export const STATUS_STEPS: Status[] = ["submitted", "assigned", "in_progress", "delivered", "completed"];

// SK-0142: the short handle people say out loud.
export const requestNo = (n: number) => `SK-${String(n).padStart(4, "0")}`;

// Same rule as the DB check constraint, so the user sees the error before the round-trip.
const driveLink = z
  .string()
  .trim()
  .regex(/^https:\/\/(drive|docs)\.google\.com\//i, "Paste a Google Drive link (https://drive.google.com/…)");

// Empty form fields arrive as "", store them as NULL.
const optional = (max: number) =>
  z.string().trim().max(max).transform((v) => v || null);

export const requestSchema = z.object({
  title: z.string().trim().min(1, "Give the video a title").max(150),
  raw_drive_link: driveLink,
  description: optional(4000),
  platform: optional(40),
  aspect_ratio: optional(10),
  target_duration: optional(40),
  style_notes: optional(4000),
  reference_links: optional(2000),
  deadline: z.string().trim().transform((v) => v || null),
});

export const deliverySchema = z.object({
  request_id: z.uuid(),
  final_drive_link: driveLink,
  notes: optional(2000),
});

// Turn a Drive file link into its embeddable preview URL (folders can't be previewed).
export function drivePreviewUrl(link: string) {
  const id = link.match(/\/file\/d\/([\w-]+)/)?.[1] ?? link.match(/[?&]id=([\w-]+)/)?.[1];
  return id ? `https://drive.google.com/file/d/${id}/preview` : null;
}

export function formatDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export type ActionState = { error?: string; ok?: string } | undefined;
