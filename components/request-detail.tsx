import { ActionForm, SubmitButton } from "@/components/form";
import { addComment } from "@/lib/actions/requests";
import { STATUS, drivePreviewUrl, formatDate, type Status } from "@/lib/requests";
import type { RequestDetail } from "@/lib/queries";
import Link from "next/link";

// Request page sections shared by the editor and creator views.

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function DriveLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="btn btn-quiet" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (opens Google Drive in a new tab)</span>
    </a>
  );
}

export function Brief({ r }: { r: RequestDetail }) {
  const facts: [string, React.ReactNode][] = [
    ["Creator", r.influencer?.full_name ?? "—"],
    ["Editor", r.editor?.full_name ?? "Not assigned yet"],
    ["Expected", formatDate(r.deadline)],
    ["Length", r.target_duration ?? "—"],
    ["Platform", r.platform ?? "—"],
    ["Filed", formatDate(r.created_at)],
  ]; // six facts: fills both the 2- and 3-column grid with no empty cell
  return (
    <section aria-labelledby="brief-title" className="flex flex-col gap-4">
      <h2 id="brief-title" className="section-title">Brief</h2>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-3">
        {facts.map(([k, v]) => (
          <div key={k} className="bg-paper p-3">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="num font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {r.description && <p className="max-w-[65ch] whitespace-pre-wrap">{r.description}</p>}
      {r.style_notes && (
        <div>
          <h3 className="font-semibold">Style notes</h3>
          <p className="max-w-[65ch] whitespace-pre-wrap text-ink-2">{r.style_notes}</p>
        </div>
      )}
      {r.reference_links && (
        <div>
          <h3 className="font-semibold">References</h3>
          <p className="max-w-[65ch] whitespace-pre-wrap break-all text-ink-2">{r.reference_links}</p>
        </div>
      )}
      <div>
        <DriveLink href={r.raw_drive_link}>Open raw footage</DriveLink>
      </div>
    </section>
  );
}

export function Deliveries({ r, emptyText }: { r: RequestDetail; emptyText: string }) {
  const [latest, ...older] = r.deliveries;
  const preview = latest && drivePreviewUrl(latest.final_drive_link);
  return (
    <section aria-labelledby="cuts-title" className="flex flex-col gap-4">
      <h2 id="cuts-title" className="section-title">Finished cuts</h2>
      {!latest && <p className="text-muted">{emptyText}</p>}
      {latest && (
        <div className="panel flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold">Version {latest.version}</p>
            <p className="text-sm text-muted">{when(latest.created_at)}, by {latest.editor?.full_name ?? "editor"}</p>
          </div>
          {preview && (
            // Drive only shows the preview to people the file is shared with; the button below always works.
            <iframe
              src={preview}
              title={`Preview of version ${latest.version}`}
              className="aspect-video w-full rounded-md border border-rule bg-paper-2"
              allow="autoplay"
              loading="lazy"
            />
          )}
          {latest.notes && <p className="whitespace-pre-wrap">{latest.notes}</p>}
          <div><DriveLink href={latest.final_drive_link}>Open in Google Drive</DriveLink></div>
        </div>
      )}
      {older.length > 0 && (
        <ul className="flex flex-col gap-2">
          {older.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2">
              <span>Version {d.version}, <span className="text-muted">{when(d.created_at)}</span></span>
              <a className="underline" href={d.final_drive_link} target="_blank" rel="noopener noreferrer">Open version {d.version}</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Conversation({ r }: { r: RequestDetail }) {
  return (
    <section aria-labelledby="talk-title" className="flex flex-col gap-4">
      <h2 id="talk-title" className="section-title">Conversation</h2>
      {r.comments.length === 0 ? (
        <p className="text-muted">{r.activityPage > 1 ? "No more messages on this page." : "No messages yet. Questions about the brief go here."}</p>
      ) : (
        <ol className="thread">
          {r.comments.map((c) => (
            <li key={c.id}>
              <p><span className="who">{c.author?.full_name ?? "Someone"}</span> <span className="when">{when(c.created_at)}</span></p>
              <p className="body">{c.body}</p>
            </li>
          ))}
        </ol>
      )}
      <ActionForm action={addComment} className="flex flex-col gap-3">
        <input type="hidden" name="request_id" value={r.id} />
        <label className="field">
          <span>Message</span>
          <textarea name="body" className="input" required maxLength={4000} />
        </label>
        <div className="flex flex-wrap gap-2">
          <SubmitButton className="btn btn-quiet" pending="Sending…">Send message</SubmitButton>
        </div>
      </ActionForm>
    </section>
  );
}

export function ActivityPages({ r, href }: { r: RequestDetail; href: string }) {
  if (r.activityPage === 1 && !r.hasMoreActivity) return null;
  return (
    <nav aria-label="Conversation and history pages" className="flex flex-wrap items-center gap-2">
      {r.activityPage > 1 && <Link href={`${href}?activity=${r.activityPage - 1}#talk-title`} className="btn btn-quiet">Newer activity</Link>}
      {r.hasMoreActivity && <Link href={`${href}?activity=${r.activityPage + 1}#talk-title`} className="btn btn-quiet">Older activity</Link>}
    </nav>
  );
}

export function History({ items }: { items: RequestDetail["history"] }) {
  return (
    <section aria-labelledby="history-title" className="flex flex-col gap-3">
      <h2 id="history-title" className="section-title">History</h2>
      <ol className="flex flex-col gap-2 text-[0.9375rem]">
        {items.map((h) => (
          <li key={h.id} className="flex flex-wrap justify-between gap-x-4 border-b border-rule pb-2">
            <span><strong className="font-semibold">{STATUS[h.to_status as Status]}</strong>{h.by && <span className="text-muted">, {h.by.full_name}</span>}</span>
            <span className="num text-muted">{when(h.changed_at)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
