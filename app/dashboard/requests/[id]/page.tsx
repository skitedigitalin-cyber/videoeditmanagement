import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { Brief, Conversation, Deliveries, History } from "@/components/request-detail";
import { ProgressSteps, TitleCard } from "@/components/request-ui";
import { setStatus } from "@/lib/actions/requests";
import { requireRole } from "@/lib/auth";
import { getRequest } from "@/lib/queries";
import { requestNo } from "@/lib/requests";

export async function generateMetadata({ params }: PageProps<"/dashboard/requests/[id]">): Promise<Metadata> {
  const r = await getRequest((await params).id);
  return { title: `${requestNo(r.number)} ${r.title}` };
}

export default async function CreatorRequestPage({ params }: PageProps<"/dashboard/requests/[id]">) {
  await requireRole("influencer");
  const r = await getRequest((await params).id);
  const delivered = r.status === "delivered";

  return (
    <div className="flex flex-col gap-6">
      <Link href="/dashboard" className="w-fit text-sm text-muted underline">Back to my videos</Link>
      <TitleCard number={r.number} title={r.title} status={r.status} platform={r.platform} aspect={r.aspect_ratio} />
      <ProgressSteps status={r.status} />

      {/* The one decision a creator makes: shown first, only when there's a cut to judge. */}
      {delivered && (
        <section className="panel flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between" aria-labelledby="decide-title">
          <div>
            <h2 id="decide-title" className="section-title">Version {r.deliveries[0]?.version} is ready</h2>
            <p className="text-muted">Watch it below. Approve it, or write what to change in the conversation.</p>
          </div>
          <ActionForm action={setStatus}>
            <input type="hidden" name="request_id" value={r.id} />
            <input type="hidden" name="status" value="completed" />
            <SubmitButton pending="Approving…">Approve this cut</SubmitButton>
          </ActionForm>
        </section>
      )}

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-10">
          <Deliveries r={r} emptyText="Your editor hasn't delivered a cut yet. It will show up here." />
          <Conversation r={r} canRequestRevision={delivered} />
          <Brief r={r} />
        </div>
        <aside className="flex flex-col gap-8" aria-label="Request details">
          <History items={r.history} />
          {r.status === "submitted" && (
            <section className="flex flex-col gap-2" aria-labelledby="cancel-title">
              <h2 id="cancel-title" className="section-title">Changed your mind?</h2>
              <p className="text-sm text-muted">You can cancel until an editor picks it up. It stays in your list as cancelled.</p>
              <ActionForm action={setStatus}>
                <input type="hidden" name="request_id" value={r.id} />
                <input type="hidden" name="status" value="cancelled" />
                <SubmitButton className="btn btn-danger" pending="Cancelling…">Cancel request</SubmitButton>
              </ActionForm>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
