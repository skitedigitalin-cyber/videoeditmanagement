import Link from "next/link";
import { DeleteRequest } from "@/components/delete-request";
import { ActionForm, SubmitButton } from "@/components/form";
import { archiveRequest } from "@/lib/actions/requests";
import { STATUS, STATUS_STEPS, formatDate, requestNo, type Status } from "@/lib/requests";

// Shared pieces used by both the editor and creator screens.

export type RequestRow = {
  id: string;
  number: number;
  title: string;
  status: Status;
  archived_at: string | null;
  can_delete_directly?: boolean;
  deadline: string | null;
  influencer: { full_name: string } | null;
  editor: { full_name: string } | null;
};

export function StatusPill({ status }: { status: Status }) {
  return <span className="pill" data-status={status}>{STATUS[status]}</span>;
}

// What the painted banner says, in release-poster language. Still plain about the state.
const BANNER: Record<Status, string> = {
  submitted: "Waiting for an editor",
  assigned: "Editor on it",
  in_progress: "Now editing",
  delivered: "Ready to watch",
  revision_requested: "Changes requested",
  completed: "Released",
  cancelled: "Cancelled",
};

// Signature element: every request opens with its painted title card.
export function TitleCard({
  number,
  title,
  status,
  platform,
  aspect,
}: {
  number: number;
  title: string;
  status: Status;
  platform: string | null;
  aspect: string | null;
}) {
  return (
    <section className="title-card" data-status={status} aria-labelledby="request-title">
      <div className="kicker-row">
        <span className="num">{requestNo(number)}</span>
        {platform && <span>{platform}</span>}
        {aspect && <span className="num">{aspect}</span>}
      </div>
      <h1 id="request-title">{title}</h1>
      <p className="banner">
        <span className="sr-only">Status: </span>
        {BANNER[status]}
      </p>
    </section>
  );
}

// Five-step strip. Revision counts as "back in editing"; cancelled shows nothing.
export function ProgressSteps({ status }: { status: Status }) {
  if (status === "cancelled") return null;
  const current = status === "revision_requested" ? "in_progress" : status;
  const at = STATUS_STEPS.indexOf(current);
  return (
    <ol className="steps" aria-label="Progress">
      {STATUS_STEPS.map((s, i) => (
        <li key={s} data-state={i < at ? "done" : i === at ? "now" : "todo"} aria-current={i === at ? "step" : undefined}>
          {STATUS[s]}
        </li>
      ))}
    </ol>
  );
}

const isOverdue = (r: RequestRow) =>
  r.deadline && !["delivered", "completed", "cancelled"].includes(r.status) && new Date(r.deadline) < new Date(new Date().toDateString());

export function RequestTable({ rows, hrefBase, showCreator, canDelete = false }: { rows: RequestRow[]; hrefBase: string; showCreator: boolean; canDelete?: boolean }) {
  return (
    <div className="panel overflow-hidden">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">No.</th>
            <th scope="col">Title</th>
            {showCreator && <th scope="col" className="hidden md:table-cell">Creator</th>}
            <th scope="col" className="hidden md:table-cell">Editor</th>
            <th scope="col" className="hidden md:table-cell">Expected</th>
            <th scope="col">Status</th>
            {canDelete && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-status={r.status}>
              <td className="num font-semibold whitespace-nowrap">{requestNo(r.number)}</td>
              <td className="min-w-0">
                <Link href={`${hrefBase}/${r.id}`} className="row-link row-title">{r.title}</Link>
                {/* On phones the hidden columns fold into one line under the title. */}
                <span className="mt-1 block text-sm text-muted md:hidden">
                  {[showCreator && r.influencer?.full_name, r.deadline && `Expected ${formatDate(r.deadline)}`].filter(Boolean).join(", ")}
                </span>
              </td>
              {showCreator && <td className="hidden md:table-cell">{r.influencer?.full_name ?? "—"}</td>}
              <td className="hidden md:table-cell">{r.editor?.full_name ?? <span className="text-muted">Unassigned</span>}</td>
              <td className={`num hidden whitespace-nowrap md:table-cell ${isOverdue(r) ? "overdue" : ""}`}>
                {formatDate(r.deadline)}
                {isOverdue(r) && <span className="block text-sm">Overdue</span>}
              </td>
              <td><StatusPill status={r.status} /></td>
              {canDelete && <td className="relative z-10">
                <div className="flex flex-col items-start gap-3">
                  {(r.status === "completed" || r.status === "cancelled") && (
                    <ActionForm action={archiveRequest} className="flex flex-col gap-3">
                      <input type="hidden" name="request_id" value={r.id} />
                      <input type="hidden" name="restore" value={r.archived_at ? "true" : "false"} />
                      <SubmitButton className="btn btn-quiet">{r.archived_at ? "Restore" : "Archive"}</SubmitButton>
                    </ActionForm>
                  )}
                  {(r.archived_at || r.can_delete_directly) && <DeleteRequest id={r.id} number={r.number} title={r.title} />}
                </div>
              </td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Filter chips + pager share this: build a URL that keeps the other params.
export function withParams(base: string, params: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

export function Pager({ base, params, page, total, pageSize }: { base: string; params: Record<string, string | undefined>; page: number; total: number; pageSize: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-between gap-4" aria-label="Pages">
      <span className="num text-sm text-muted">Page {page} of {pages}</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="btn btn-quiet" href={withParams(base, { ...params, page: String(page - 1) })}>Previous</Link>}
        {page < pages && <Link className="btn btn-quiet" href={withParams(base, { ...params, page: String(page + 1) })}>Next</Link>}
      </div>
    </nav>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="panel flex flex-col items-start gap-3 p-8">
      <h2 className="section-title">{title}</h2>
      {children}
    </div>
  );
}
