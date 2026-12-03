import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { ActivityPages, Brief, Conversation, Deliveries, History } from "@/components/request-detail";
import { ProgressSteps, TitleCard } from "@/components/request-ui";
import { advanceRequest } from "@/lib/actions/requests";
import { ReasonAction, WorkflowFields } from "@/components/request-workflow";
import { requireRole } from "@/lib/auth";
import { activityPageFrom, getRequest } from "@/lib/queries";
import { requestNo } from "@/lib/requests";

export async function generateMetadata({ params, searchParams }: PageProps<"/dashboard/requests/[id]">): Promise<Metadata> {
  const r = await getRequest((await params).id, activityPageFrom((await searchParams).activity));
  return { title: `${requestNo(r.number)} ${r.title}` };
}

export default async function CreatorRequestPage({ params, searchParams }: PageProps<"/dashboard/requests/[id]">) {
  await requireRole("influencer");
  const r = await getRequest((await params).id, activityPageFrom((await searchParams).activity));
  const cut = r.status === "delivered" ? r.deliveries[0] : undefined;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/dashboard" className="w-fit text-sm text-muted underline">Back to my videos</Link>
      <TitleCard number={r.number} title={r.title} status={r.status} platform={r.platform} aspect={r.aspect_ratio} />
      <ProgressSteps status={r.status} />

      {/* The one decision a creator makes: shown first, only when there's a cut to judge. */}
      {cut && (
        <section className="panel flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between" aria-labelledby="decide-title">
          <div>
            <h2 id="decide-title" className="section-title">Version {cut.version} is ready</h2>
            <p className="text-muted">Watch the cut below, then approve it or request changes.</p>
          </div>
          <div className="flex flex-col gap-3">
            <ActionForm action={advanceRequest}>
              <WorkflowFields r={r} intent="approve" deliveryId={cut.id} />
              <SubmitButton pending="Approving…">Approve this cut</SubmitButton>
            </ActionForm>
            <ReasonAction r={r} intent="revise" label="Request changes" deliveryId={cut.id} />
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-10">
          <Deliveries r={r} emptyText="Your editor hasn't delivered a cut yet. It will show up here." />
          <Conversation r={r} />
          <ActivityPages r={r} href={`/dashboard/requests/${r.id}`} />
          <Brief r={r} />
        </div>
        <aside className="flex flex-col gap-8" aria-label="Request details">
          <History items={r.history} />
          {r.status === "submitted" && (
            <ReasonAction r={r} intent="cancel" label="Cancel request" />
          )}
        </aside>
      </div>
    </div>
  );
}
