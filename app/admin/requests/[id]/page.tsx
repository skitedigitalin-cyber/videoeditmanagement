import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { Brief, Conversation, Deliveries, History } from "@/components/request-detail";
import { ProgressSteps, TitleCard } from "@/components/request-ui";
import { addDelivery, assignEditor, setStatus } from "@/lib/actions/requests";
import { requireRole } from "@/lib/auth";
import { getRequest, listEditors } from "@/lib/queries";
import { STATUS, requestNo, type Status } from "@/lib/requests";

export async function generateMetadata({ params }: PageProps<"/admin/requests/[id]">): Promise<Metadata> {
  const r = await getRequest((await params).id);
  return { title: `${requestNo(r.number)} ${r.title}` };
}

// Statuses an editor sets by hand. "Delivered" comes from adding a cut; "Revision" from the creator.
const MANUAL: Status[] = ["submitted", "assigned", "in_progress", "completed", "cancelled"];

export default async function AdminRequestPage({ params }: PageProps<"/admin/requests/[id]">) {
  const me = await requireRole("admin");
  const { id } = await params;
  const [r, editors] = await Promise.all([getRequest(id), listEditors()]);
  const closed = r.status === "completed" || r.status === "cancelled";

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin" className="w-fit text-sm text-muted underline">Back to requests</Link>
      <TitleCard number={r.number} title={r.title} status={r.status} platform={r.platform} aspect={r.aspect_ratio} />
      <ProgressSteps status={r.status} />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-10">
          <Deliveries r={r} emptyText="Nothing delivered yet. Add the finished cut's Drive link on the right." />
          <Brief r={r} />
          <Conversation r={r} />
        </div>

        <aside className="flex flex-col gap-8" aria-label="Editor controls">
          <section className="panel flex flex-col gap-4 p-4" aria-labelledby="assign-title">
            <h2 id="assign-title" className="section-title">Editor</h2>
            <ActionForm action={assignEditor} className="flex flex-col gap-3">
              <input type="hidden" name="request_id" value={r.id} />
              <label className="field">
                <span>Assigned to</span>
                {/* key: remount after a save so the select shows the new saved value, not the stale one */}
                <select key={r.assigned_editor_id ?? "none"} name="editor_id" className="input" defaultValue={r.assigned_editor_id ?? ""}>
                  <option value="">Nobody yet</option>
                  {editors.map((e) => (
                    <option key={e.id} value={e.id}>{e.id === me.id ? `${e.full_name} (me)` : e.full_name}</option>
                  ))}
                </select>
              </label>
              <SubmitButton className="btn btn-quiet">Save editor</SubmitButton>
            </ActionForm>
            {!r.assigned_editor_id && (
              <ActionForm action={assignEditor}>
                <input type="hidden" name="request_id" value={r.id} />
                <input type="hidden" name="editor_id" value={me.id} />
                <SubmitButton className="btn btn-primary w-full" pending="Taking it…">Take this job</SubmitButton>
              </ActionForm>
            )}
          </section>

          <section className="panel flex flex-col gap-4 p-4" aria-labelledby="deliver-title">
            <h2 id="deliver-title" className="section-title">Deliver a cut</h2>
            {closed ? (
              <p className="text-muted">This request is {STATUS[r.status].toLowerCase()}.</p>
            ) : (
              <ActionForm action={addDelivery} className="flex flex-col gap-3">
                <input type="hidden" name="request_id" value={r.id} />
                <label className="field">
                  <span>Google Drive link</span>
                  <input name="final_drive_link" type="url" required className="input" placeholder="https://drive.google.com/file/d/…" />
                  <small>Share it with {r.influencer?.email ?? "the creator"} first.</small>
                </label>
                <label className="field">
                  <span>Note for the creator (optional)</span>
                  <textarea name="notes" className="input" maxLength={2000} />
                </label>
                <SubmitButton pending="Delivering…">Deliver version {r.deliveries.length + 1}</SubmitButton>
              </ActionForm>
            )}
          </section>

          <section className="panel flex flex-col gap-4 p-4" aria-labelledby="status-title">
            <h2 id="status-title" className="section-title">Status</h2>
            <ActionForm action={setStatus} className="flex flex-col gap-3">
              <input type="hidden" name="request_id" value={r.id} />
              <label className="field">
                <span>Move to</span>
                <select key={r.status} name="status" className="input" defaultValue={MANUAL.includes(r.status) ? r.status : "in_progress"}>
                  {MANUAL.map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
                </select>
              </label>
              <SubmitButton className="btn btn-quiet">Update status</SubmitButton>
            </ActionForm>
          </section>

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
