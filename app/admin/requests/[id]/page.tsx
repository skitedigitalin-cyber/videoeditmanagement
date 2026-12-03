import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { ActivityPages, Brief, Conversation, Deliveries, History } from "@/components/request-detail";
import { ProgressSteps, TitleCard } from "@/components/request-ui";
import { advanceRequest } from "@/lib/actions/requests";
import { ReasonAction, WorkflowFields } from "@/components/request-workflow";
import { requireRole } from "@/lib/auth";
import { activityPageFrom, getRequest, listEditors } from "@/lib/queries";
import { requestNo } from "@/lib/requests";

export async function generateMetadata({ params, searchParams }: PageProps<"/admin/requests/[id]">): Promise<Metadata> {
  const r = await getRequest((await params).id, activityPageFrom((await searchParams).activity));
  return { title: `${requestNo(r.number)} ${r.title}` };
}

export default async function AdminRequestPage({ params, searchParams }: PageProps<"/admin/requests/[id]">) {
  const me = await requireRole("admin", "editor");
  const isAdmin = me.role === "admin";
  const { id } = await params;
  const activityPage = activityPageFrom((await searchParams).activity);
  const [r, editors] = await Promise.all([getRequest(id, activityPage), isAdmin ? listEditors() : []]);
  const closed = r.status === "completed" || r.status === "cancelled";
  const assigned = !!r.assigned_editor_id && (!isAdmin || editors.some((editor) => editor.id === r.assigned_editor_id));
  const canStart = assigned && (r.status === "assigned" || r.status === "revision_requested");
  const canDeliver = assigned && r.status === "in_progress";

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin" className="w-fit text-sm text-muted underline">Back to requests</Link>
      <TitleCard number={r.number} title={r.title} status={r.status} platform={r.platform} aspect={r.aspect_ratio} />
      <ProgressSteps status={r.status} />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-10">
          <Deliveries r={r} emptyText="Nothing delivered yet." />
          <Brief r={r} />
          <Conversation r={r} />
          <ActivityPages r={r} href={`/admin/requests/${r.id}`} />
        </div>

        <aside className="flex flex-col gap-8" aria-label="Editor controls">
          {isAdmin && !closed && (
            <section className="panel flex flex-col gap-4 p-4" aria-labelledby="assign-title">
              <h2 id="assign-title" className="section-title">Assignment</h2>
              <ActionForm action={advanceRequest} className="flex flex-col gap-3">
                <WorkflowFields r={r} intent="assign" />
                <label className="field">
                  <span>Assigned to</span>
                  <select key={r.assigned_editor_id ?? "none"} name="editor_id" className="input" defaultValue={assigned ? r.assigned_editor_id ?? "" : ""} required>
                    <option value="" disabled>Choose an editor</option>
                    {editors.map((editor) => (
                      <option key={editor.id} value={editor.id}>{editor.full_name}{editor.id === me.id ? " (you)" : ""}</option>
                    ))}
                  </select>
                </label>
                {!assigned && r.assigned_editor_id && <p className="text-sm text-muted">Choose an active editor to continue.</p>}
                <SubmitButton className="btn btn-quiet" pending="Assigning…">Save assignment</SubmitButton>
              </ActionForm>
              {!r.assigned_editor_id && (
                <ActionForm action={advanceRequest}>
                  <WorkflowFields r={r} intent="take" />
                  <SubmitButton pending="Assigning…">Assign to me</SubmitButton>
                </ActionForm>
              )}
            </section>
          )}
          {canStart && (
            <ActionForm action={advanceRequest}>
              <WorkflowFields r={r} intent="start" />
              <SubmitButton pending="Starting…">Start editing</SubmitButton>
            </ActionForm>
          )}
          {canDeliver && (
            <section className="panel flex flex-col gap-4 p-4" aria-labelledby="deliver-title">
              <h2 id="deliver-title" className="section-title">Deliver a cut</h2>
              <ActionForm action={advanceRequest} className="flex flex-col gap-3">
                <WorkflowFields r={r} intent="deliver" />
                <label className="field">
                  <span>Finished cut link</span>
                  <input name="final_drive_link" type="url" required className="input" placeholder="https://drive.google.com/file/d/…" />
                  <small>Give {r.influencer?.email ?? "the creator"} access in Google Drive first.</small>
                </label>
                <label className="field">
                  <span>Note for the creator (optional)</span>
                  <textarea name="notes" className="input" maxLength={2000} />
                </label>
                <SubmitButton pending="Delivering…">Deliver version {(r.deliveries[0]?.version ?? 0) + 1}</SubmitButton>
              </ActionForm>
            </section>
          )}
          {r.status === "delivered" && (
            <p className="panel p-4 text-sm text-muted">
              {r.deliveries.length ? "Waiting for the creator to approve the cut or request changes." : "This request has no cut on record. Ask an admin to review its status."}
            </p>
          )}
          {r.archived_at && <p className="notice notice-ok">Archived. Restore this task from the Archived list before reopening it.</p>}
          {isAdmin && !r.archived_at && (closed
            ? <ReasonAction r={r} intent="reopen" label="Reopen request" />
            : <ReasonAction r={r} intent="cancel" label="Cancel request" />)}

          <section className="flex flex-col gap-2" aria-labelledby="creator-title">
            <h2 id="creator-title" className="section-title">Creator contact</h2>
            <p className="font-semibold">{r.influencer?.full_name}</p>
            <a className="break-all underline" href={`mailto:${r.influencer?.email}`}>{r.influencer?.email}</a>
            {r.influencer?.phone && <a className="underline" href={`tel:${r.influencer.phone}`}>{r.influencer.phone}</a>}
          </section>

          <History items={r.history} />
        </aside>
      </div>
    </div>
  );
}
